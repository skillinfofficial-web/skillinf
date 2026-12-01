import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { hashSecret, isLegacyBcryptHash } from '@/lib/passwordHash';
import { signScopedToken } from '@/lib/auth';
import { generateRandomPassword, isSafeHttpUrl, sha256Hex } from '@/lib/security';
import { generateUniqueInternId } from '@/lib/internId';

const FALLBACK_DOMAINS = [
  'AI & Machine Learning', 'Data Science', 'Web Development', 'Full Stack Development',
  'Python Development', 'Data Analytics', 'Cloud Computing', 'Cybersecurity', 'UI/UX Design', 'Automation',
];

function err(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

// GET /api/auth/resume-resubmit?id=<token> — prefill sign-up form via cryptographically random token
export async function GET(req: NextRequest) {
  try {
    const token = req.nextUrl.searchParams.get('id')?.trim();
    if (!token || token.length < 24) return err('Invalid or expired resubmission link.');

    const tokenHash = await sha256Hex(token);
    const db = await getDatabase();
    const user = await db.collection('users').findOne({
      resubmitTokenHash: tokenHash,
      resubmitTokenExpiresAt: { $gt: new Date() },
    });
    if (!user) return err('Invalid or expired resubmission link.', 404);

    if (user.resumeverify === true) {
      return err('Your resume is already verified. Please sign in to your dashboard.', 409);
    }

    return NextResponse.json({
      success: true,
      user: {
        id:                token,
        name:              (user.name as string) ?? '',
        collegeUniversity: (user.collegeUniversity as string) ?? '',
        email:             (user.email as string) ?? '',
        mobileNumber:      (user.mobileNumber as string) ?? '',
        domain:            (user.domain as string) ?? '',
        startDate:         (user.startDate as string) ?? '',
        referralCode:      (user.referredBy as string) ?? '',
        resumeLink:        (user.resumeLink as string) ?? '',
        resumeStatus:      (user.resumeStatus as string) ?? 'rejected',
        hasJoinedWhatsapp: user.hasJoinedWhatsapp === true,
      },
    });
  } catch (e) {
    console.error('[GET /api/auth/resume-resubmit]', e);
    return err('Server error. Please try again.', 500);
  }
}

// POST /api/auth/resume-resubmit — update existing user doc validated by single-use token
export async function POST(req: Request) {
  try {
    const {
      userId: token, name, email, mobileNumber, domain, startDate,
      referralCode, collegeUniversity, resumeLink,
    } = await req.json();

    if (!token || typeof token !== 'string' || token.trim().length < 24) {
      return err('Invalid or expired resubmission token.');
    }

    if (!name?.trim())              return err('Name is required.');
    if (!collegeUniversity?.trim()) return err('College / University name is required.');
    if (!email?.trim())             return err('Email is required.');
    if (!mobileNumber?.trim())      return err('Mobile number is required.');
    if (!domain)                    return err('Please select a domain.');
    if (!resumeLink?.trim())        return err('Resume Drive link is required.');
    if (!isSafeHttpUrl(resumeLink)) return err('Please enter a valid Resume Drive link (starting with https://).');
    if (!startDate)                 return err('Start date is required.');
    if (!/^\d{10}$/.test(mobileNumber.trim())) return err('Enter a valid 10-digit mobile number.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return err('Enter a valid email address.');

    const tokenHash = await sha256Hex(token.trim());
    const db = await getDatabase();
    const existing = await db.collection('users').findOne({
      resubmitTokenHash: tokenHash,
      resubmitTokenExpiresAt: { $gt: new Date() },
    });
    if (!existing) return err('Invalid or expired resubmission link.', 404);
    if (existing.resumeverify === true) {
      return err('Your resume is already verified. Please sign in to your dashboard.', 409);
    }

    let validDomains: string[] = [];
    try {
      const domainDocs = await db.collection('Domains').find({}).toArray();
      validDomains = domainDocs.map((d) => d.name as string);
    } catch { /* fall through */ }
    if (validDomains.length === 0) validDomains = FALLBACK_DOMAINS;
    if (!validDomains.includes(domain)) return err(`"${domain}" is not a valid domain.`);

    const emailNorm = email.trim().toLowerCase();

    const duplicateOther = await db.collection('users').findOne({
      email: emailNorm,
      domain,
      _id: { $ne: existing._id },
    });
    if (duplicateOther) {
      return err(`Another enrollment already exists for ${domain} with this email.`, 409);
    }

    let referredBy: string | null = null;
    if (referralCode?.trim()) {
      const refUpper = referralCode.trim().toUpperCase();
      const referrer = await db.collection('users').findOne({ myReferralCode: refUpper });
      if (!referrer) return err('Invalid referral code. Please check and try again.');
      if ((referrer.email as string) === emailNorm) return err('You cannot use your own referral code.');
      referredBy = refUpper;
    }

    const endDateObj = new Date(startDate);
    endDateObj.setDate(endDateObj.getDate() + 30);
    const endDate = endDateObj.toISOString().split('T')[0];

    const cleanName = name.trim();
    const internId =
      typeof existing.internId === 'string' && existing.internId.trim()
        ? existing.internId.trim()
        : await generateUniqueInternId(db, cleanName);
    const cleanMobile = mobileNumber.trim();
    const existingMobileHash = typeof existing.mobileHash === 'string' ? existing.mobileHash : '';
    const mobileHash =
      existing.mobileNumber === cleanMobile && existingMobileHash && !isLegacyBcryptHash(existingMobileHash)
        ? existingMobileHash
        : await hashSecret(cleanMobile);
    const generatedPassword = generateRandomPassword(12);
    const passwordHash = await hashSecret(generatedPassword);

    const now = new Date();
    const nowISTStr = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    await db.collection('users').updateOne(
      { _id: existing._id },
      {
        $set: {
          internId,
          name:              cleanName,
          email:             emailNorm,
          mobileNumber:      cleanMobile,
          mobileHash,
          passwordHash,
          domain,
          startDate,
          endDate,
          collegeUniversity: collegeUniversity.trim(),
          referredBy,
          resumeLink:        resumeLink.trim(),
          resumeverify:      false,
          resumeStatus:      'pending',
          updatedAt:         now,
          updatedAtIST:      nowISTStr,
        },
        $unset: {
          password: '',
          resubmitTokenHash: '',
          resubmitTokenExpiresAt: '',
        },
      },
    );

    const userIdStr = existing._id.toString();
    const waToken = signScopedToken('wa_join', userIdStr, 3600);
    return NextResponse.json({
      success: true,
      userId: userIdStr,
      waToken,
      hasJoinedWhatsapp: existing.hasJoinedWhatsapp === true,
      message: 'Resume link resubmitted successfully. Our team will verify it and email you soon.',
    });
  } catch (e) {
    console.error('[POST /api/auth/resume-resubmit]', e);
    return err('Server error. Please try again.', 500);
  }
}
