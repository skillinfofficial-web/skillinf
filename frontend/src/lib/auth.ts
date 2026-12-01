import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';

export const COOKIE_NAME = 'Skillinf_token';
export const MAX_AGE     = 7 * 24 * 60 * 60; // 7 days in seconds

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET is not configured.');
  }
  return secret;
}

export interface TokenPayload {
  userId: string;
  email:  string;
  name:   string;
  iat?:   number;
  exp?:   number;
}

export function signToken(payload: Omit<TokenPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getJwtSecret(), { algorithm: 'HS256', expiresIn: MAX_AGE });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as TokenPayload;
  } catch {
    return null;
  }
}

export interface ScopedTokenPayload {
  purpose: string;
  userId: string;
  iat?: number;
  exp?: number;
}

export function signScopedToken(purpose: string, userId: string, expiresInSec = 3600): string {
  return jwt.sign({ purpose, userId }, getJwtSecret(), { algorithm: 'HS256', expiresIn: expiresInSec });
}

export function verifyScopedToken(token: string, expectedPurpose: string): ScopedTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] }) as ScopedTokenPayload;
    if (!decoded || decoded.purpose !== expectedPurpose || !decoded.userId) return null;
    return decoded;
  } catch {
    return null;
  }
}

/** Read + verify the auth cookie from the incoming request context. */
export async function getAuthUser(): Promise<TokenPayload | null> {
  try {
    const store  = await cookies();
    const cookie = store.get(COOKIE_NAME);
    if (!cookie?.value) return null;
    return verifyToken(cookie.value);
  } catch {
    return null;
  }
}

/** Attach an HTTP-only auth cookie to any NextResponse. */
export function setAuthCookie(res: NextResponse, token: string): void {
  res.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge:   MAX_AGE,
    path:     '/',
  });
}

/** Clear the auth cookie on a NextResponse. */
export function clearAuthCookie(res: NextResponse): void {
  res.cookies.set(COOKIE_NAME, '', {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge:   0,
    path:     '/',
  });
}
