import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import {
  ADMIN_COOKIE_NAME,
  AdminPagePermission,
  clearAdminSessionCookie,
  constantTimeEqualStr,
  setAdminSessionCookie,
  signAdminToken,
  verifyAdminToken,
} from '@/lib/adminAuth';

export async function verifyMasterPassword(candidate: string): Promise<boolean> {
  const hash = process.env.ADMIN_MASTER_PASSWORD_HASH?.trim();
  if (hash) {
    return bcrypt.compare(candidate, hash);
  }
  const plain = process.env.ADMIN_MASTER_PASSWORD?.trim();
  if (plain) {
    return constantTimeEqualStr(candidate, plain);
  }
  return false;
}

export function getMasterEmail(): string {
  return (process.env.ADMIN_MASTER_EMAIL?.trim() || 'skillinfofficial@gmail.com').toLowerCase();
}

// GET — return verified admin session info (refreshing sub-admin permissions from DB)
export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminToken(token);
  if (!session) {
    return NextResponse.json({ success: false, authenticated: false }, { status: 401 });
  }

  if (session.role === 'sub') {
    try {
      const db = await getDatabase();
      const doc = await db.collection('admin_credentials').findOne(
        { email: session.email.toLowerCase() },
        { projection: { permissions: 1, label: 1 } },
      );
      if (!doc) {
        const res = NextResponse.json({ success: false, authenticated: false }, { status: 401 });
        clearAdminSessionCookie(res);
        return res;
      }
      const freshPermissions = Array.isArray(doc.permissions)
        ? (doc.permissions as AdminPagePermission[])
        : [];
      const freshLabel = (doc.label as string) || session.label;
      const res = NextResponse.json({
        success: true,
        authenticated: true,
        role: 'sub',
        email: session.email,
        label: freshLabel,
        permissions: freshPermissions,
      });
      if (
        JSON.stringify(freshPermissions) !== JSON.stringify(session.permissions) ||
        freshLabel !== session.label
      ) {
        const remainingTtl = Math.max(60, session.exp - Math.floor(Date.now() / 1000));
        const refreshed = await signAdminToken(
          { role: 'sub', email: session.email, label: freshLabel, permissions: freshPermissions },
          remainingTtl,
        );
        setAdminSessionCookie(res, refreshed);
      }
      return res;
    } catch (e) {
      console.error('[GET /api/admin/auth]', e);
      return NextResponse.json({ success: false, message: 'Database error.' }, { status: 500 });
    }
  }

  return NextResponse.json({
    success: true,
    authenticated: true,
    role: session.role,
    email: session.email,
    label: session.label,
    permissions: session.permissions,
  });
}

// POST — verify master or sub-admin credential and issue signed HttpOnly cookie
export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return NextResponse.json({ success: false, message: 'Missing fields.' }, { status: 400 });
    }

    const emailNorm = email.trim().toLowerCase();
    const masterEmail = getMasterEmail();

    // 1. Check Master Admin against server-side environment config
    if (emailNorm === masterEmail) {
      const masterOk = await verifyMasterPassword(password);
      if (!masterOk) {
        return NextResponse.json({ success: false, message: 'Invalid credentials.' }, { status: 401 });
      }
      const token = await signAdminToken({
        role: 'master',
        email: masterEmail,
        label: 'Master Admin',
        permissions: [],
      });
      const res = NextResponse.json({
        success: true,
        role: 'master',
        label: 'Master Admin',
        email: masterEmail,
        permissions: [],
      });
      setAdminSessionCookie(res, token);
      return res;
    }

    // 2. Sub-admin credential check
    const db = await getDatabase();
    const doc = await db.collection('admin_credentials').findOne({ email: emailNorm });

    if (!doc) {
      return NextResponse.json({ success: false, message: 'Invalid credentials.' }, { status: 401 });
    }

    const match = await bcrypt.compare(password, doc.passwordHash);
    if (!match) {
      return NextResponse.json({ success: false, message: 'Invalid credentials.' }, { status: 401 });
    }

    const permissions = Array.isArray(doc.permissions) ? (doc.permissions as AdminPagePermission[]) : [];
    const label = (doc.label as string) || 'Admin';
    const token = await signAdminToken({
      role: 'sub',
      email: doc.email as string,
      label,
      permissions,
    });

    const res = NextResponse.json({
      success: true,
      role: 'sub',
      label,
      email: doc.email,
      permissions,
    });
    setAdminSessionCookie(res, token);
    return res;
  } catch (e) {
    console.error('[POST /api/admin/auth]', e);
    return NextResponse.json({ success: false, message: 'Authentication error.' }, { status: 500 });
  }
}

// DELETE — sign out (clears HttpOnly admin_session cookie)
export async function DELETE() {
  const res = NextResponse.json({ success: true });
  clearAdminSessionCookie(res);
  return res;
}
