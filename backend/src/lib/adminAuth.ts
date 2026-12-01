import { NextRequest, NextResponse } from 'next/server';

export const ADMIN_COOKIE_NAME = 'admin_session';
export const ADMIN_SESSION_TTL_SEC = 8 * 60 * 60; // 8 hours

export interface AdminPagePermission {
  key: string;
  view: boolean;
  edit: boolean;
}

export interface AdminSessionPayload {
  role: 'master' | 'sub';
  email: string;
  label: string;
  permissions: AdminPagePermission[];
  exp: number;
}

function getSigningSecret(): string {
  const secret = process.env.ADMIN_SESSION_SECRET?.trim() || process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('ADMIN_SESSION_SECRET is not configured (min 16 chars).');
  }
  return secret;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function getHmacKey(secret: string, usage: 'sign' | 'verify'): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    [usage],
  );
}

export async function signAdminToken(
  payload: Omit<AdminSessionPayload, 'exp'>,
  ttlSec = ADMIN_SESSION_TTL_SEC,
): Promise<string> {
  const full: AdminSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSec,
  };
  const body = toBase64Url(new TextEncoder().encode(JSON.stringify(full)));
  const key = await getHmacKey(getSigningSecret(), 'sign');
  const sig = await globalThis.crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return `${body}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyAdminToken(token: string | undefined | null): Promise<AdminSessionPayload | null> {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sigB64] = parts;
  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return null;

  try {
    const key = await getHmacKey(getSigningSecret(), 'verify');
    const sigBuf = new Uint8Array(sigBytes).buffer as ArrayBuffer;
    const ok = await globalThis.crypto.subtle.verify(
      'HMAC',
      key,
      sigBuf,
      new TextEncoder().encode(body),
    );
    if (!ok) return null;

    const payloadBytes = fromBase64Url(body);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as AdminSessionPayload;
    if (!parsed || (parsed.role !== 'master' && parsed.role !== 'sub')) return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setAdminSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: ADMIN_SESSION_TTL_SEC,
    path: '/',
  });
}

export function clearAdminSessionCookie(res: NextResponse): void {
  res.cookies.set(ADMIN_COOKIE_NAME, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 0,
    path: '/',
  });
}

export function hasAdminPermission(
  session: AdminSessionPayload,
  pageKey?: string,
  requireEdit = false,
): boolean {
  if (session.role === 'master') return true;
  if (!pageKey) return true;
  const perm = session.permissions?.find(p => p.key === pageKey);
  if (!perm) return false;
  return requireEdit ? perm.edit === true : (perm.view === true || perm.edit === true);
}

export async function requireAdmin(
  req: NextRequest,
  opts?: { pageKey?: string; requireEdit?: boolean; masterOnly?: boolean },
): Promise<{ session: AdminSessionPayload } | { error: NextResponse }> {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminToken(token);
  if (!session) {
    return { error: NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 }) };
  }
  if (opts?.masterOnly && session.role !== 'master') {
    return { error: NextResponse.json({ success: false, message: 'Forbidden.' }, { status: 403 }) };
  }
  if (opts?.pageKey && !hasAdminPermission(session, opts.pageKey, opts.requireEdit)) {
    return { error: NextResponse.json({ success: false, message: 'Insufficient permissions.' }, { status: 403 }) };
  }
  return { session };
}

export function constantTimeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}
