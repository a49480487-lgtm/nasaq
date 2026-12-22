import { NextResponse, type NextRequest } from 'next/server'
import { FASTAPI_URL, TOKEN_COOKIE, TOKEN_MAX_AGE } from '@/lib/backend'

export async function POST(request: NextRequest) {
  try {
    const res = await fetch(`${FASTAPI_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: await request.text(),
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      const d = json?.detail
      const msg = typeof d === 'string' ? d : Array.isArray(d) ? d.map((x: { msg?: string }) => x.msg).join(', ') : 'Request failed'
      return NextResponse.json({ detail: msg }, { status: res.status })
    }
    const out = NextResponse.json({ user: json.user })
    out.cookies.set(TOKEN_COOKIE, json.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
      path: '/',
      maxAge: TOKEN_MAX_AGE,
    })
    return out
  } catch {
    return NextResponse.json({ detail: 'Backend unavailable. Is the FastAPI server running?' }, { status: 502 })
  }
}
