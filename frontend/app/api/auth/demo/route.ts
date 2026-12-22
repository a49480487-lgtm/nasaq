import { NextResponse } from 'next/server'
import { FASTAPI_URL, TOKEN_COOKIE, TOKEN_MAX_AGE } from '@/lib/backend'

/**
 * Demo sign-in: opens the seeded demo account so a reviewer can look around without
 * registering. Disabled unless DEMO_AUTOLOGIN=1, and only ever signs in the demo user.
 */
export async function GET() {
  if (process.env.DEMO_AUTOLOGIN !== '1') {
    return NextResponse.json({ detail: 'Demo sign-in is disabled.' }, { status: 404 })
  }
  try {
    const res = await fetch(`${FASTAPI_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'demo@nasaq.app', password: 'nasaq-demo-2026' }),
      signal: AbortSignal.timeout(15_000),
      cache: 'no-store',
    })
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      return NextResponse.json({ detail: 'Demo account missing. Run: python scripts/seed_demo.py' }, { status: res.status })
    }
    const out = NextResponse.redirect(new URL('/model', process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'))
    out.cookies.set(TOKEN_COOKIE, json.access_token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
      path: '/',
      maxAge: TOKEN_MAX_AGE,
    })
    return out
  } catch {
    return NextResponse.json({ detail: 'Backend unavailable.' }, { status: 502 })
  }
}
