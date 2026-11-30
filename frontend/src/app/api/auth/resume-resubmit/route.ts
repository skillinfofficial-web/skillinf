import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { generateStudentPassword } from '@/lib/studentPassword';
import { hashSecret, isLegacyBcryptHash } from '@/lib/passwordHash';

const FALLBACK_DOMAINS = [
  'AI & Machine Learning', 'Data Science', 'Web Development', 'Full Stack Development',
  'Python Development', 'Data Analytics', 'Cloud Computing', 'Cybersecurity', 'UI/UX Design', 'Automation',
];

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function err(message: string, status = 400) {
  return NextResponse.json({ success: false, message }, { status });
}

// GET /api/auth/resume-resubmit?id=<userId> — prefill sign-up form for resume resubmission
export async function GET(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get('id')?.trim();
    if (!id) return err('Resubmission ID is required.');

    let objId: ObjectId;
    try {
      objId = new ObjectId(id);
    } catch {
      return err('Invalid resubmission link.');
    }

    const db = await getDatabase();
    const user = await db.collection('users').findOne({ _id: objId });
    if (!user) return err('Account not found for this resubmission link.', 404);

    if (user.resumeverify === true) {
      return err('Your resume is already verified. Please sign in to your dashboard.', 409);
    }

    return NextResponse.json({
      success: true,
      user: {
        id:                user._id.toString(),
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

// POST /api/auth/resume-resubmit — update the existing user doc with new resume link (no duplicate doc)
export async function POST(req: Request) {
  try {
    const {
      userId, name, email, mobileNumber, domain, startDate,
      referralCode, collegeUniversity, resumeLink,
    } = await req.json();

    if (!userId) return err('Resubmission ID is required.');
    let objId: ObjectId;
    try {
      objId = new ObjectId(String(userId));
    } catch {
      return err('Invalid resubmission ID.');
    }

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
    const existing = await db.collection('users').findOne({ _id: objId });
    if (!existing) return err('Account not found.', 404);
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

    // Ensure updating email/domain doesn't collide with another enrollment record
    const duplicateOther = await db.collection('users').findOne({
      email: emailNorm,
      domain,
      _id: { $ne: objId },
    });
    if (duplicateOther) {
      return err(`Another enrollment already exists for ${domain} with this email.`, 409);
    }

    // Validate optional referral code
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
    const cleanMobile = mobileNumber.trim();
    const existingMobileHash = typeof existing.mobileHash === 'string' ? existing.mobileHash : '';
    const mobileHash =
      existing.mobileNumber === cleanMobile && existingMobileHash && !isLegacyBcryptHash(existingMobileHash)
        ? existingMobileHash
        : await hashSecret(cleanMobile);
    const generatedPassword = generateStudentPassword(cleanName, cleanMobile);
    const passwordHash = await hashSecret(generatedPassword);

    const now = new Date();
    const nowISTStr = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    await db.collection('users').updateOne(
      { _id: objId },
      {
        $set: {
          name:              cleanName,
          email:             emailNorm,
          mobileNumber:      cleanMobile,
          mobileHash,
          password:          generatedPassword,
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
      },
    );

    return NextResponse.json({
      success: true,
      userId: objId.toString(),
      hasJoinedWhatsapp: existing.hasJoinedWhatsapp === true,
      message: 'Resume link resubmitted successfully. Our team will verify it and email you soon.',
    });
  } catch (e) {
    console.error('[POST /api/auth/resume-resubmit]', e);
    return err('Server error. Please try again.', 500);
  }
}
