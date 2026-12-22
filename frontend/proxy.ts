import { NextResponse, type NextRequest } from 'next/server'

const PUBLIC = ['/login', '/register']

/** Page guard: signed-out visitors go to /login, signed-in visitors skip /login and /register. */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const signedIn = request.cookies.has('tci_token')
  const isPublic = PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'))

  if (!signedIn && !isPublic) {
    const url = new URL('/login', request.url)
    if (pathname !== '/') url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }
  if (signedIn && isPublic) return NextResponse.redirect(new URL('/', request.url))
  return NextResponse.next()
}

export const config = {
  // skip API routes, Next internals and static files (api routes enforce auth through the backend)
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)'],
}
