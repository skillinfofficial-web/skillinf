import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { istTimestamps } from '@/lib/ist';
import { hashSecret, isLegacyBcryptHash, verifySecret } from '@/lib/passwordHash';
import { signScopedToken } from '@/lib/auth';
import { generateRandomCode, generateRandomPassword, getClientIp, isRateLimited } from '@/lib/security';
import { generateUniqueInternId } from '@/lib/internId';

const FALLBACK_DOMAINS = [
  'AI & Machine Learning', 'Data Science', 'Web Development', 'Full Stack Development',
  'Python Development', 'Data Analytics', 'Cloud Computing', 'Cybersecurity', 'UI/UX Design', 'Automation',
];

function genReferralCode(): string {
  return 'SKL' + generateRandomCode(6, 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789');
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    if (isRateLimited(`register:${ip}`, 20, 15 * 60 * 1000)) {
      return err('Too many requests. Please try again later.', 429);
    }

    const {
      name, email, mobileNumber, domain, startDate,
      referralCode, collegeUniversity, resumeLink,
    } = await req.json();

    // endDate is always fixed: startDate + 30 days (internship duration)
    const endDateObj = startDate ? new Date(startDate) : new Date();
    endDateObj.setDate(endDateObj.getDate() + 30);
    const endDate = endDateObj.toISOString().split('T')[0];

    if (!name?.trim())              return err('Name is required.');
    if (!collegeUniversity?.trim()) return err('College / University name is required.');
    if (!email?.trim())             return err('Email is required.');
    if (!mobileNumber?.trim())      return err('Mobile number is required.');
    if (!domain)                    return err('Please select a domain.');
    if (!resumeLink?.trim())        return err('Resume Drive link is required.');
    if (!isValidHttpUrl(resumeLink)) return err('Please enter a valid Resume Drive link (starting with https://).');
    if (!startDate)                 return err('Start date is required.');
    if (!/^\d{10}$/.test(mobileNumber.trim())) return err('Enter a valid 10-digit mobile number.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return err('Enter a valid email address.');

    const db = await getDatabase();

    let validDomains: string[] = [];
    try {
      const domainDocs = await db.collection('Domains').find({}).toArray();
      validDomains = domainDocs.map((d) => d.name as string);
    } catch { /* fall through */ }
    if (validDomains.length === 0) validDomains = FALLBACK_DOMAINS;
    if (!validDomains.includes(domain)) return err(`"${domain}" is not a valid domain.`);

    const emailNorm = email.trim().toLowerCase();

    const exactDuplicate = await db.collection('users').findOne({ email: emailNorm, domain });
    if (exactDuplicate) return err(`You are already enrolled in ${domain} with this email.`, 409);

    // Validate optional referral code
    let referredBy: string | null = null;
    if (referralCode?.trim()) {
      const refUpper = referralCode.trim().toUpperCase();
      const referrer = await db.collection('users').findOne({ myReferralCode: refUpper });
      if (!referrer) return err('Invalid referral code. Please check and try again.');
      if ((referrer.email as string) === emailNorm) return err('You cannot use your own referral code.');
      referredBy = refUpper;
    }

    const existingUser = await db.collection('users').findOne({ email: emailNorm });
    let mobileHash: string;

    if (existingUser) {
      const mobileMatches = await verifySecret(mobileNumber.trim(), (existingUser.mobileHash as string) ?? '');
      if (!mobileMatches) return err('Unable to verify existing account details for this email.', 401);
      mobileHash = isLegacyBcryptHash((existingUser.mobileHash as string) ?? '')
        ? await hashSecret(mobileNumber.trim())
        : (existingUser.mobileHash as string);
    } else {
      mobileHash = await hashSecret(mobileNumber.trim());
    }

    // Reuse code for same user, generate new for first-time
    let myReferralCode: string = existingUser?.myReferralCode as string || '';
    if (!myReferralCode) {
      let attempts = 0;
      do {
        myReferralCode = genReferralCode();
        const exists = await db.collection('users').findOne({ myReferralCode });
        if (!exists) break;
      } while (++attempts < 10);
    }

    const finalName = existingUser ? (existingUser.name as string) : name.trim();
    const internId = await generateUniqueInternId(db, finalName);
    const generatedPassword = generateRandomPassword(12);
    const passwordHash = await hashSecret(generatedPassword);

    const now = new Date();
    const nowISTStr = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    const result = await db.collection('users').insertOne({
      internId,
      name:                finalName,
      email:               emailNorm,
      mobileNumber:        mobileNumber.trim(),
      mobileHash,
      passwordHash,
      domain,
      startDate,
      endDate,
      collegeUniversity:   collegeUniversity.trim(),
      resumeLink:          resumeLink.trim(),
      resumeverify:        false,
      resumeStatus:        'pending',
      myReferralCode,
      referredBy,
      linkedinVerified:    false as boolean | 'pending',
      linkedinPostUrl:     null as string | null,
      steps:               { step1: false, step2: false, step3: false, step4: false },
      submissions:         { step1: null as string | null, step2: null as string | null, step3: null as string | null, step4: null as string | null },
      certificateUnlocked: false,
      paymentDone:         false,
      hasJoinedWhatsapp:   false,
      createdAt:           now,
      createdAtIST:        nowISTStr,
      updatedAt:           now,
      updatedAtIST:        nowISTStr,
      ...istTimestamps('registeredAt'),   // registeredAt + registeredAtIST
    });

    const userIdStr = result.insertedId.toString();
    const waToken = signScopedToken('wa_join', userIdStr, 3600);
    const isAdditional = !!existingUser;
    return NextResponse.json({
      success: true,
      userId: userIdStr,
      waToken,
      hasJoinedWhatsapp: existingUser?.hasJoinedWhatsapp === true,
      message: isAdditional
        ? `Successfully submitted for ${domain}! Our team will verify your resume and email you.`
        : 'Submission received successfully.',
      isAdditional,
    }, { status: 201 });

  } catch (e) {
    console.error('[POST /api/auth/register]', e);
    return NextResponse.json({ success: false, message: 'Server error. Please try again.' }, { status: 500 });
  }
}

function err(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}
