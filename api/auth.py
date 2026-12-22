"""Register / login / current user. Passwords: scrypt (stdlib). Tokens: JWT HS256 (PyJWT), 7 days."""
import base64
import hashlib
import hmac
import os
import re
import secrets
import time
from collections import defaultdict, deque
from pathlib import Path

import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, field_validator

from . import db

router = APIRouter(prefix="/api/auth", tags=["auth"])
_bearer = HTTPBearer(auto_error=False)
TOKEN_DAYS = 7


_EPHEMERAL_SECRET = secrets.token_hex(32)


def _secret() -> str:
    env = os.environ.get("JWT_SECRET", "").strip()
    if env:
        return env
    # Never write secrets to disk inside the project tree; use an ephemeral in-memory key for dev.
    return _EPHEMERAL_SECRET


def hash_password(pw: str) -> str:
    salt = os.urandom(16)
    h = hashlib.scrypt(pw.encode(), salt=salt, n=2 ** 14, r=8, p=1, dklen=32)
    return "scrypt$" + base64.b64encode(salt).decode() + "$" + base64.b64encode(h).decode()


def verify_password(pw: str, stored: str) -> bool:
    try:
        _, salt, h = stored.split("$")
        calc = hashlib.scrypt(pw.encode(), salt=base64.b64decode(salt), n=2 ** 14, r=8, p=1, dklen=32)
        return hmac.compare_digest(calc, base64.b64decode(h))
    except Exception:
        return False


def make_token(user_id: int) -> str:
    return jwt.encode({"sub": str(user_id), "exp": int(time.time()) + TOKEN_DAYS * 86400}, _secret(), algorithm="HS256")


class Credentials(BaseModel):
    email: str = Field(max_length=120)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def _email(cls, v: str) -> str:
        v = v.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", v):
            raise ValueError("invalid email")
        return v


class RegisterIn(Credentials):
    name: str = Field(min_length=1, max_length=80)


_fails: dict[str, deque] = defaultdict(lambda: deque(maxlen=10))


def _throttle(key: str) -> None:
    q = _fails[key]
    while q and q[0] < time.time() - 300:
        q.popleft()
    if len(q) >= 5:
        raise HTTPException(429, "Too many failed attempts. Try again in a few minutes.")


def _user_out(row) -> dict:
    return {"id": row["id"], "email": row["email"], "name": row["name"]}


@router.post("/register", status_code=201)
def register(body: RegisterIn):
    with db.connect() as c:
        if c.execute("SELECT 1 FROM users WHERE email = ?", (body.email,)).fetchone():
            raise HTTPException(409, "This email is already registered.")
        cur = c.execute("INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)",
                        (body.email, body.name.strip(), hash_password(body.password)))
        row = c.execute("SELECT * FROM users WHERE id = ?", (cur.lastrowid,)).fetchone()
    return {"access_token": make_token(row["id"]), "token_type": "bearer", "user": _user_out(row)}


@router.post("/login")
def login(body: Credentials, request: Request):
    key = f"{body.email}|{request.client.host if request.client else ''}"
    _throttle(key)
    with db.connect() as c:
        row = c.execute("SELECT * FROM users WHERE email = ?", (body.email,)).fetchone()
    if not row or not verify_password(body.password, row["password_hash"]):
        _fails[key].append(time.time())
        raise HTTPException(401, "Wrong email or password.")
    return {"access_token": make_token(row["id"]), "token_type": "bearer", "user": _user_out(row)}


def current_user(cred: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    if cred is None:
        raise HTTPException(401, "Not authenticated.")
    try:
        uid = int(jwt.decode(cred.credentials, _secret(), algorithms=["HS256"])["sub"])
    except Exception:
        raise HTTPException(401, "Invalid or expired token.")
    with db.connect() as c:
        row = c.execute("SELECT * FROM users WHERE id = ?", (uid,)).fetchone()
    if not row:
        raise HTTPException(401, "User no longer exists.")
    return _user_out(row)


@router.get("/me")
def me(user: dict = Depends(current_user)):
    return user
