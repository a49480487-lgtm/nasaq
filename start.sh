#!/usr/bin/env bash
# Nasaq - one-click start for macOS and Linux.
# Run:  bash start.sh      (safe to run more than once)
set -uo pipefail

cd "$(dirname "$0")" || exit 1
HERE="$PWD"

# ---- locate the application folder: the one that contains pyproject.toml ----
ROOT=""
if [ -f "$HERE/build/pyproject.toml" ]; then ROOT="$HERE/build"
elif [ -f "$HERE/pyproject.toml" ]; then ROOT="$HERE"
else
  for d in "$HERE"/*/; do
    if [ -f "${d}pyproject.toml" ]; then ROOT="${d%/}"; break; fi
  done
fi
if [ -z "$ROOT" ]; then
  printf "\n!! Could not find the application folder (the one containing pyproject.toml).\n"
  printf "   Keep start.sh next to the build folder and run it again.\n\n"
  exit 1
fi

PORT_API=8000
PORT_WEB=3000
LOGS="$ROOT/logs"
mkdir -p "$LOGS"

say() { printf "\n==> %s\n" "$1"; }
fail() {
  printf "\n!! %s\n\n" "$1"
  exit 1
}

say "Nasaq: preparing the app in $ROOT"

# ---- Python ----
if command -v python3 >/dev/null 2>&1; then PY=python3
elif command -v python >/dev/null 2>&1; then PY=python
else fail "Python is not installed. Install Python 3.10 or newer from https://www.python.org/downloads/ and run this again."; fi

PYBIN="$ROOT/.venv/bin/python"
if [ -e "$PYBIN" ] && ! "$PYBIN" -c "import sys" >/dev/null 2>&1; then
  say "The Python environment from an earlier run is incomplete, rebuilding it"
  rm -rf "$ROOT/.venv"
fi
if [ ! -x "$PYBIN" ]; then
  say "Creating the Python environment (first run only, this takes a minute)"
  cd "$ROOT" || fail "Could not enter $ROOT"
  "$PY" -m venv "$ROOT/.venv" || fail "Could not create the Python environment. Install the 'venv' module for your Python and run this again."
fi

if ! "$PYBIN" -c "import textile_color" >/dev/null 2>&1; then
  say "Installing the Python packages in $ROOT (first run only, this takes a few minutes)"
  cd "$ROOT" || fail "Could not enter $ROOT"
  "$PYBIN" -m pip install --quiet --upgrade pip >/dev/null 2>&1
  if ! "$PYBIN" -m pip install --no-input -e ".[dev,api]" >"$LOGS/pip.log" 2>&1; then
    say "The editable install did not work, installing the dependencies directly instead"
    "$PYBIN" -m pip install numpy pandas scikit-learn xgboost scipy colour-science fastapi "uvicorn[standard]" python-jose passlib python-multipart joblib pyyaml pytest httpx >>"$LOGS/pip.log" 2>&1
  fi
  cd "$ROOT" || fail "Could not enter $ROOT"
  if ! "$PYBIN" -c "import textile_color" >/dev/null 2>&1; then
    fail "The Python packages did not install. The details are in logs/pip.log - check your internet connection and run this again."
  fi
fi

# ---- Node ----
if command -v pnpm >/dev/null 2>&1; then PKG=pnpm
elif command -v npm >/dev/null 2>&1; then PKG=npm
else fail "Node.js is not installed. Install the LTS version from https://nodejs.org/ and run this again."; fi
command -v node >/dev/null 2>&1 || fail "Node.js is not installed. Install the LTS version from https://nodejs.org/ and run this again."

[ -d "$ROOT/frontend" ] || fail "The frontend folder is missing inside $ROOT."
cd "$ROOT/frontend" || fail "Could not enter the frontend folder."

if [ ! -x node_modules/.bin/next ]; then
  say "Installing the interface packages with $PKG (first run only, this takes a few minutes)"
  if [ "$PKG" = pnpm ]; then pnpm install || fail "Interface installation failed. Check your internet connection and run this again."
  else npm install --no-audit --no-fund || fail "Interface installation failed. Check your internet connection and run this again."; fi
fi

if [ ! -f .next/BUILD_ID ]; then
  say "Building the interface (first run only, this takes a couple of minutes)"
  if [ "$PKG" = pnpm ]; then pnpm build || fail "The interface build failed. Run this again; if it keeps failing, delete the folder frontend/.next and retry."
  else npm run build || fail "The interface build failed. Run this again; if it keeps failing, delete the folder frontend/.next and retry."; fi
fi

# ---- already running? ----
if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT_WEB/" 2>/dev/null; then
  say "Nasaq is already running. Opening it in your browser."
  (command -v xdg-open >/dev/null 2>&1 && xdg-open "http://localhost:$PORT_WEB" >/dev/null 2>&1) \
    || (command -v open >/dev/null 2>&1 && open "http://localhost:$PORT_WEB" >/dev/null 2>&1) || true
  exit 0
fi

# ---- backend ----
say "Starting the calculation service"
cd "$ROOT" || fail "Could not enter $ROOT"
DEMO_AUTOLOGIN=1 "$PYBIN" -m uvicorn api.main:app --host 127.0.0.1 --port "$PORT_API" >"$LOGS/backend.log" 2>&1 &
API_PID=$!

for i in $(seq 1 60); do
  if curl -s -o /dev/null --max-time 1 "http://127.0.0.1:$PORT_API/api/health"; then break; fi
  sleep 1
done
if ! curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT_API/api/health"; then
  kill "$API_PID" 2>/dev/null
  fail "The calculation service did not start. The details are in logs/backend.log."
fi
say "Calculation service is ready"

# ---- interface ----
say "Starting the app"
cd "$ROOT/frontend" || fail "Could not enter the frontend folder"
DEMO_AUTOLOGIN=1 NEXT_PUBLIC_BASE_URL="http://localhost:$PORT_WEB" "$PKG" start >"$LOGS/frontend.log" 2>&1 &
WEB_PID=$!

for i in $(seq 1 90); do
  if curl -s -o /dev/null --max-time 1 "http://localhost:$PORT_WEB/login"; then break; fi
  sleep 1
done
if ! curl -s -o /dev/null --max-time 2 "http://localhost:$PORT_WEB/login"; then
  kill "$WEB_PID" "$API_PID" 2>/dev/null
  fail "The app did not start. The details are in logs/frontend.log."
fi

say "Nasaq is running at http://localhost:$PORT_WEB"
say "Sign in with demo@nasaq.app / nasaq-demo-2026, or open http://localhost:$PORT_WEB/api/auth/demo to go straight in."
say "Keep this window open. Press Ctrl+C to stop."

trap 'kill $WEB_PID $API_PID 2>/dev/null; exit 0' INT TERM
(command -v xdg-open >/dev/null 2>&1 && xdg-open "http://localhost:$PORT_WEB" >/dev/null 2>&1) \
  || (command -v open >/dev/null 2>&1 && open "http://localhost:$PORT_WEB" >/dev/null 2>&1) || true
wait
