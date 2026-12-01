import { NextRequest, NextResponse } from 'next/server';

// Pages that are ALWAYS accessible even during maintenance
const ALLOWED_PATHS = [
  '/maintenance',
  '/sign-in',
  '/admin',
  '/api/',
  '/_next/',
  '/fonts/',
  '/favicon',
  '/icon',
  '/apple-touch-icon',
  '/robots.txt',
  '/sitemap.xml',
];

// Use the backend Render URL — Cloudflare Workers cannot self-fetch their own
// origin (causes a WORKER_SELF_REFERENCE error), so we call the backend API
// which connects to the same MongoDB database.
const BACKEND_URL = process.env.NEXT_PUBLIC_BASE_URL ?? 'https://skillinf-backend.onrender.com';

// Isolate-level 30s cache so every navigation does not block waiting on Render
let cachedMaintenance: { value: boolean; expiresAt: number } | null = null;
const CACHE_TTL_MS = 30_000;

async function isMaintenanceModeEnabled(): Promise<boolean> {
  const now = Date.now();
  if (cachedMaintenance && now < cachedMaintenance.expiresAt) {
    return cachedMaintenance.value;
  }

  try {
    const res = await fetch(`${BACKEND_URL}/api/site-settings`, {
      headers: { 'cache-control': 'no-store' },
      signal: AbortSignal.timeout(1500),
    });

    if (res.ok) {
      const data = await res.json();
      const val = data?.settings?.maintenanceMode === true;
      cachedMaintenance = { value: val, expiresAt: now + CACHE_TTL_MS };
      return val;
    }
  } catch {
    // Fail-open if backend is unreachable or cold-starting
    cachedMaintenance = { value: false, expiresAt: now + 10_000 };
  }

  return false;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (ALLOWED_PATHS.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  if (await isMaintenanceModeEnabled()) {
    const maintenanceUrl = request.nextUrl.clone();
    maintenanceUrl.pathname = '/maintenance';
    return NextResponse.redirect(maintenanceUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|fonts/|favicon|icon|apple-touch-icon|robots\\.txt|sitemap\\.xml|maintenance|sign-in|admin|api/).*)',
  ],
};
