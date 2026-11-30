import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { signToken, setAuthCookie } from '@/lib/auth';
import { hashSecret, isLegacyBcryptHash, verifySecret } from '@/lib/passwordHash';
import type { Document } from 'mongodb';

async function verifyUserPassword(
  user: Document,
  rawPassword: string,
  cache: Map<string, boolean>,
): Promise<boolean> {
  const checkHash = async (hash: string): Promise<boolean> => {
    if (cache.has(hash)) return cache.get(hash)!;
    const ok = await verifySecret(rawPassword, hash);
    cache.set(hash, ok);
    return ok;
  };

  if (typeof user.passwordHash === 'string' && user.passwordHash) {
    if (await checkHash(user.passwordHash)) return true;
  }
  if (typeof user.password === 'string' && user.password) {
    return rawPassword === user.password;
  }
  // Legacy accounts created before resume verification & custom dashboard passwords
  if (typeof user.mobileHash === 'string' && user.mobileHash) {
    return checkHash(user.mobileHash);
  }
  return false;
}

function unverifiedMessage(user: Document): string {
  if (user.resumeStatus === 'rejected') {
    return 'Your resume link needs resubmission. Please check your email and resubmit your Google Drive link with public view permission.';
  }
  return 'Your resume verification is still pending. Once verified, you will receive your dashboard login ID and password by email.';
}

async function upgradeLegacyHashesIfNeeded(
  db: Awaited<ReturnType<typeof getDatabase>>,
  user: Document,
  rawPassword: string,
): Promise<void> {
  try {
    const updates: Record<string, string> = {};
    if (typeof user.passwordHash === 'string' && isLegacyBcryptHash(user.passwordHash)) {
      updates.passwordHash = await hashSecret(rawPassword);
    }
    if (
      user.resumeverify === undefined &&
      typeof user.mobileHash === 'string' &&
      isLegacyBcryptHash(user.mobileHash)
    ) {
      updates.mobileHash = await hashSecret(rawPassword);
    }
    if (Object.keys(updates).length > 0) {
      await db.collection('users').updateMany(
        { email: user.email, ...(updates.mobileHash ? { mobileHash: user.mobileHash } : {}) },
        { $set: updates },
      );
    }
  } catch {
    // Non-blocking optimization
  }
}

export async function POST(req: Request) {
  try {
    const { email, password, domainId } = await req.json();

    if (!email?.trim() || !password?.trim()) {
      return NextResponse.json({ success: false, message: 'Email and password are required.' }, { status: 400 });
    }

    const db = await getDatabase();
    const emailNorm = email.trim().toLowerCase();
    const rawPassword = password.trim();
    const hashCache = new Map<string, boolean>();

    // ── Find ALL enrollments for this email ─────────────────────────────────
    const allUsers = await db.collection('users')
      .find(
        { email: emailNorm },
        {
          projection: {
            _id: 1,
            name: 1,
            email: 1,
            domain: 1,
            mobileHash: 1,
            password: 1,
            passwordHash: 1,
            resumeverify: 1,
            resumeStatus: 1,
            hasJoinedWhatsapp: 1,
            createdAt: 1,
          },
        },
      )
      .sort({ createdAt: -1 })
      .toArray();

    if (allUsers.length === 0) {
      return NextResponse.json({ success: false, message: 'No account found with this email.' }, { status: 401 });
    }

    // Separate enrollments eligible to sign in (resumeverify === true OR legacy without resumeverify === false)
    const eligibleUsers = allUsers.filter(u => u.resumeverify !== false);
    if (eligibleUsers.length === 0) {
      return NextResponse.json(
        { success: false, message: unverifiedMessage(allUsers[0]) },
        { status: 403 },
      );
    }

    // ── If domainId is explicitly picked, verify against that exact record ─
    if (domainId) {
      const picked = allUsers.find(u => u._id.toString() === domainId);
      if (!picked) {
        return NextResponse.json({ success: false, message: 'Invalid domain selection.' }, { status: 400 });
      }
      if (picked.resumeverify === false) {
        return NextResponse.json({ success: false, message: unverifiedMessage(picked) }, { status: 403 });
      }
      const valid = await verifyUserPassword(picked, rawPassword, hashCache);
      if (!valid) {
        const msg = picked.resumeverify === true
          ? 'Incorrect password. Please use the 10-character password sent in your verification email.'
          : 'Incorrect password. Use your registered mobile number.';
        return NextResponse.json({ success: false, message: msg }, { status: 401 });
      }

      await upgradeLegacyHashesIfNeeded(db, picked, rawPassword);
      const token = signToken({ userId: picked._id.toString(), email: picked.email as string, name: picked.name as string });
      const res = NextResponse.json({
        success: true,
        message: 'Signed in successfully.',
        hasJoinedWhatsapp: picked.hasJoinedWhatsapp === true,
      });
      setAuthCookie(res, token);
      return res;
    }

    // ── Check password against eligible enrollments (cached per distinct hash)
    const matchingUsers: Document[] = [];
    for (const candidate of eligibleUsers) {
      if (await verifyUserPassword(candidate, rawPassword, hashCache)) {
        matchingUsers.push(candidate);
      }
    }

    if (matchingUsers.length === 0) {
      const usesNewPassword = eligibleUsers.some(u => u.resumeverify === true || Boolean(u.passwordHash));
      const msg = usesNewPassword
        ? 'Incorrect password. Please use the password sent in your verification email (or your registered mobile number for older accounts).'
        : 'Incorrect password. Use your registered mobile number.';
      return NextResponse.json({ success: false, message: msg }, { status: 401 });
    }

    // ── Multiple verified domains: need user to pick one ────────────────────
    if (matchingUsers.length > 1) {
      return NextResponse.json({
        success: false,
        requireDomainSelect: true,
        message: 'You have multiple domain enrollments. Please select which internship to sign into.',
        domains: matchingUsers.map(u => ({
          id:     u._id.toString(),
          domain: u.domain as string,
        })),
      }, { status: 200 });
    }

    // ── Single verified domain ──────────────────────────────────────────────
    const user = matchingUsers[0];
    await upgradeLegacyHashesIfNeeded(db, user, rawPassword);
    const token = signToken({ userId: user._id.toString(), email: user.email as string, name: user.name as string });
    const res = NextResponse.json({
      success: true,
      message: 'Signed in successfully.',
      hasJoinedWhatsapp: user.hasJoinedWhatsapp === true,
    });
    setAuthCookie(res, token);
    return res;
  } catch (e) {
    console.error('[POST /api/auth/login]', e);
    return NextResponse.json({ success: false, message: 'Server error. Please try again.' }, { status: 500 });
  }
}
