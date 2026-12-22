import { NextResponse, type NextRequest } from 'next/server'
import { FASTAPI_URL, TOKEN_COOKIE } from '@/lib/backend'

/** Forwards /api/* to FastAPI and attaches the JWT from the httpOnly cookie (the browser never sees the token). */
async function forward(request: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const token = request.cookies.get(TOKEN_COOKIE)?.value
  const hasBody = !['GET', 'HEAD'].includes(request.method)
  try {
    const res = await fetch(`${FASTAPI_URL}/api/${path.join('/')}${request.nextUrl.search}`, {
      method: request.method,
      headers: {
        ...(hasBody ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: hasBody ? await request.text() : undefined,
      signal: AbortSignal.timeout(120_000),
      cache: 'no-store',
    })
    const text = await res.text()
    const out = new NextResponse(text, { status: res.status, headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' } })
    if (res.status === 401 && token) out.cookies.delete(TOKEN_COOKIE) // expired or invalid token
    return out
  } catch {
    return NextResponse.json({ detail: 'Backend unavailable. Is the FastAPI server running?' }, { status: 502 })
  }
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE }
