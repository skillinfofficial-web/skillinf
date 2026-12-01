import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE_NAME, verifyAdminToken } from '@/lib/adminAuth';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAdminPage = pathname.startsWith('/admin');
  const isApiRoute  = pathname.startsWith('/api');

  if (!isAdminPage && !isApiRoute) return NextResponse.next();

  // Public exemptions:
  // 1. Admin login page
  if (pathname.startsWith('/admin/login')) return NextResponse.next();
  // 2. Admin auth endpoints (login, session status, logout)
  if (pathname.startsWith('/api/admin/auth')) return NextResponse.next();
  // 3. Public read-only maintenance check used by frontend proxy
  if (pathname === '/api/site-settings' && req.method === 'GET') return NextResponse.next();

  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminToken(token);
  if (session) return NextResponse.next();

  if (isApiRoute) {
    return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });
  }

  const loginUrl = req.nextUrl.clone();
  loginUrl.pathname = '/admin/login';
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/admin/:path*', '/api/:path*'],
};
