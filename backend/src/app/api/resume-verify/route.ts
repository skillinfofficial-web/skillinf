import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { sendMail } from '@/lib/mailer';
import { hashSecret } from '@/lib/passwordHash';
import { requireAdmin } from '@/lib/adminAuth';
import { escapeHtml, generateRandomPassword, generateTokenWithHash } from '@/lib/security';
import { generateUniqueInternId } from '@/lib/internId';

export const dynamic = 'force-dynamic';

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  const ms = new Date(val as string | number | Date).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

// GET — all student resume verification submissions (pending, approved, rejected)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'linkedin-verify' });
  if ('error' in auth) return auth.error;

  try {
    const db = await getDatabase();
    const users = await db.collection('users')
      .find({
        $or: [
          { resumeLink: { $exists: true, $nin: [null, ''] } },
          { resumeverify: { $exists: true } },
        ],
      })
      .project({
        name: 1,
        email: 1,
        mobileNumber: 1,
        collegeUniversity: 1,
        domain: 1,
        resumeLink: 1,
        resumeverify: 1,
        resumeStatus: 1,
        startDate: 1,
        endDate: 1,
        createdAt: 1,
        updatedAt: 1,
      })
      .toArray();

    const statusOrder: Record<string, number> = { pending: 0, rejected: 1, approved: 2 };

    const records = users
      .map((u) => {
        const status: 'pending' | 'approved' | 'rejected' =
          u.resumeverify === true
            ? 'approved'
            : u.resumeStatus === 'rejected'
              ? 'rejected'
              : 'pending';

        return {
          _id:               u._id.toString(),
          userId:            u._id.toString(),
          name:              (u.name as string) ?? '—',
          email:             (u.email as string) ?? '—',
          mobileNumber:      (u.mobileNumber as string) ?? '',
          collegeUniversity: (u.collegeUniversity as string) ?? '—',
          domain:            (u.domain as string) ?? '—',
          resumeLink:        (u.resumeLink as string) ?? '',
          resumeverify:      u.resumeverify === true,
          status,
          startDate:         (u.startDate as string) ?? null,
          endDate:           (u.endDate as string) ?? null,
          createdAt:         u.createdAt ?? null,
          updatedAt:         u.updatedAt ?? null,
        };
      })
      .sort((a, b) => {
        const sDiff = (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9);
        if (sDiff !== 0) return sDiff;
        const tDiff = toEpochMs(b.updatedAt ?? b.createdAt) - toEpochMs(a.updatedAt ?? a.createdAt);
        if (tDiff !== 0) return tDiff;
        return b._id.localeCompare(a._id);
      });

    return NextResponse.json({ success: true, records });
  } catch (e) {
    console.error('[GET /api/resume-verify]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// PATCH — verify or unverify a student's resume submission
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'linkedin-verify', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const { userId, action } = (await req.json()) as {
      userId: string;
      action: 'verify' | 'unverify';
    };

    if (!userId || !['verify', 'unverify'].includes(action)) {
      return NextResponse.json({ success: false, message: 'Invalid payload.' }, { status: 400 });
    }

    let objId: ObjectId;
    try {
      objId = new ObjectId(userId);
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid user ID.' }, { status: 400 });
    }

    const db = await getDatabase();
    const user = await db.collection('users').findOne({ _id: objId });
    if (!user) {
      return NextResponse.json({ success: false, message: 'Student record not found.' }, { status: 404 });
    }

    const studentName   = ((user.name as string) ?? 'Student').trim() || 'Student';
    const studentEmail  = ((user.email as string) ?? '').trim();
    const mobileNumber  = ((user.mobileNumber as string) ?? '').trim();
    const domain        = ((user.domain as string) ?? 'Internship').trim() || 'Internship';

    const now = new Date();
    const nowIST = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    const safeName   = escapeHtml(studentName);
    const safeEmail  = escapeHtml(studentEmail);
    const safeDomain = escapeHtml(domain);

    let mailSent = false;

    if (action === 'verify') {
      const plainPassword = generateRandomPassword(12);
      const passwordHash  = await hashSecret(plainPassword);
      const internId =
        typeof user.internId === 'string' && user.internId.trim()
          ? user.internId.trim()
          : await generateUniqueInternId(db, studentName);

      await db.collection('users').updateOne(
        { _id: objId },
        {
          $set: {
            internId,
            resumeverify:  true,
            resumeStatus:  'approved',
            passwordHash,
            updatedAt:     now,
            updatedAtIST:  nowIST,
          },
          $unset: {
            password: '',
            resubmitTokenHash: '',
            resubmitTokenExpiresAt: '',
          },
        },
      );

      if (studentEmail) {
        try {
          const signInUrl = 'https://www.skillinf.in/sign-in';
          const safePass  = escapeHtml(plainPassword);

          const textBody = [
            `Dear ${studentName},`,
            '',
            `Congratulations! We are pleased to inform you that you have been selected for the internship opportunity at Skillinf in the ${domain} domain.`,
            '',
            'Your personalized Skillinf Dashboard credentials are ready:',
            `Dashboard Login ID (Email): ${studentEmail}`,
            `Password: ${plainPassword}`,
            `Sign-In Link: ${signInUrl}`,
            '',
            'Please sign in to your Skillinf personalized dashboard using the link above to begin your activities and continue your learning journey with us.',
            '',
            'Happy learning! Keep building, keep growing, and enjoy your learning journey with Skillinf.',
            '',
            'Warm regards,',
            'Team Skillinf',
            'Support: support@skillinf.in',
          ].join('\n');

          const htmlBody = `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4ebe7;border-radius:10px;overflow:hidden;">
              <div style="background:#007a63;padding:26px 32px;text-align:center;">
                <h1 style="color:#ffffff;margin:0;font-size:21px;font-weight:700;letter-spacing:-0.2px;">
                  Welcome to Skillinf Internship
                </h1>
              </div>
              <div style="padding:30px 32px 26px;color:#24312c;">
                <p style="font-size:15px;margin:0 0 14px;">
                  Dear <strong>${safeName}</strong>,
                </p>
                <p style="font-size:15px;line-height:1.7;color:#334155;margin:0 0 18px;">
                  Congratulations! We are delighted to inform you that you have received the internship opportunity at <strong>Skillinf</strong> in the <strong>${safeDomain}</strong> domain.
                </p>

                <div style="background:#f4fbf8;border:1px solid #a7f3d0;border-radius:8px;padding:18px 20px;margin:20px 0;">
                  <p style="margin:0 0 10px;font-size:13px;font-weight:700;color:#065f46;text-transform:uppercase;letter-spacing:0.4px;">
                    Your Dashboard Sign-In Details
                  </p>
                  <p style="margin:0 0 6px;font-size:14px;color:#1e293b;">
                    <strong>Dashboard ID (Email):</strong> ${safeEmail}
                  </p>
                  <p style="margin:0;font-size:14px;color:#1e293b;">
                    <strong>Password:</strong> <code style="background:#ffffff;border:1px solid #cbd5e1;padding:2px 8px;border-radius:4px;font-size:14px;color:#0f172a;font-weight:700;">${safePass}</code>
                  </p>
                </div>

                <p style="font-size:15px;line-height:1.7;color:#334155;margin:0 0 22px;">
                  Please sign in to your personalized Skillinf dashboard using the button below to begin your internship activities and continue your learning journey with Skillinf.
                </p>

                <div style="text-align:center;margin:24px 0;">
                  <a href="${signInUrl}"
                     style="display:inline-block;background:#00b894;color:#ffffff;text-decoration:none;padding:13px 32px;border-radius:8px;font-size:15px;font-weight:700;">
                    Sign In to Dashboard
                  </a>
                </div>

                <p style="font-size:12px;color:#64748b;margin:0 0 20px;word-break:break-all;">
                  Or open this link in your browser: <a href="${signInUrl}" style="color:#007a63;">${signInUrl}</a>
                </p>

                <p style="font-size:14px;line-height:1.7;color:#334155;margin:0 0 16px;">
                  Congratulations once again! Happy learning — build, grow, and enjoy your learning journey with us.
                </p>
                <p style="font-size:14px;line-height:1.6;color:#1e293b;margin:0;">
                  Warm regards,<br />
                  <strong>Team Skillinf</strong>
                </p>
              </div>
              <div style="padding:14px 32px;background:#f8faf9;border-top:1px solid #e4ebe7;text-align:center;">
                <p style="margin:0;font-size:12px;color:#64748b;">
                  Need help? Reply to this email or write to <a href="mailto:support@skillinf.in" style="color:#007a63;text-decoration:none;">support@skillinf.in</a>
                </p>
                <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Skillinf &mdash; Learn &bull; Build &bull; Grow</p>
              </div>
            </div>
          `;

          await sendMail({
            to:      studentEmail,
            subject: `Congratulations on Your Skillinf Internship Selection - ${domain}`,
            html:    htmlBody,
            text:    textBody,
          });
          mailSent = true;
          console.log('[Resume Verify] Approved email sent to:', studentEmail);
        } catch (mailErr) {
          mailSent = false;
          console.error('[Resume Verify] Approved email FAILED for', studentEmail, ':', mailErr);
        }
      }
    } else {
      const { rawToken, tokenHash } = generateTokenWithHash();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      await db.collection('users').updateOne(
        { _id: objId },
        {
          $set: {
            resumeverify:           false,
            resumeStatus:           'rejected',
            resubmitTokenHash:      tokenHash,
            resubmitTokenExpiresAt: expiresAt,
            updatedAt:              now,
            updatedAtIST:           nowIST,
          },
        },
      );

      if (studentEmail) {
        try {
          const resubmitUrl = `https://www.skillinf.in/sign-up?resubmit=${encodeURIComponent(rawToken)}`;

          const textBody = [
            `Dear ${studentName},`,
            '',
            `Thank you for applying for the ${domain} internship at Skillinf.`,
            '',
            'While verifying your application, our team could not open your Google Drive resume link because it either failed to load or does not have public view permission enabled.',
            '',
            'What to do next:',
            '1. Open your resume in Google Drive and click Share.',
            '2. Under General access, change access to "Anyone with the link" (Viewer).',
            '3. Click the Resubmit Resume Link below. Your details will be prefilled, and you can enter the updated Resume Drive Link directly:',
            resubmitUrl,
            '',
            'If you have any questions, please reach out to support@skillinf.in.',
            '',
            'Warm regards,',
            'Team Skillinf',
          ].join('\n');

          const htmlBody = `
            <div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e4ebe7;border-radius:10px;overflow:hidden;">
              <div style="background:#b91c1c;padding:24px 32px;text-align:center;">
                <h1 style="color:#ffffff;margin:0;font-size:20px;font-weight:700;">
                  Action Required: Resubmit Your Resume Link
                </h1>
              </div>
              <div style="padding:30px 32px 26px;color:#24312c;">
                <p style="font-size:15px;margin:0 0 14px;">
                  Dear <strong>${safeName}</strong>,
                </p>
                <p style="font-size:15px;line-height:1.7;color:#334155;margin:0 0 18px;">
                  Thank you for submitting your application for the <strong>${safeDomain}</strong> internship at Skillinf. During review, our team could not open your Resume Drive link or it does not currently have public view permission.
                </p>

                <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:16px 20px;margin:18px 0 22px;">
                  <p style="margin:0 0 8px;font-size:14px;font-weight:700;color:#991b1b;">
                    How to fix &amp; resubmit:
                  </p>
                  <ol style="margin:0;padding-left:18px;font-size:14px;color:#7f1d1d;line-height:1.8;">
                    <li>Open your resume file in Google Drive and click <strong>Share</strong>.</li>
                    <li>Set General access to <strong>Anyone with the link (Viewer)</strong>.</li>
                    <li>Click the button below to resubmit your updated link (all your registered details will already be filled in).</li>
                  </ol>
                </div>

                <div style="text-align:center;margin:24px 0;">
                  <a href="${resubmitUrl}"
                     style="display:inline-block;background:#dc2626;color:#ffffff;text-decoration:none;padding:13px 30px;border-radius:8px;font-size:15px;font-weight:700;">
                    Resubmit Resume Link
                  </a>
                </div>

                <p style="font-size:12px;color:#64748b;margin:0 0 20px;word-break:break-all;">
                  Or open this link in your browser: <a href="${resubmitUrl}" style="color:#b91c1c;">${resubmitUrl}</a>
                </p>

                <p style="font-size:14px;line-height:1.6;color:#1e293b;margin:0;">
                  Warm regards,<br />
                  <strong>Team Skillinf</strong>
                </p>
              </div>
              <div style="padding:14px 32px;background:#f8faf9;border-top:1px solid #e4ebe7;text-align:center;">
                <p style="margin:0;font-size:12px;color:#64748b;">
                  Need help? Contact <a href="mailto:support@skillinf.in" style="color:#007a63;text-decoration:none;">support@skillinf.in</a>
                </p>
                <p style="margin:4px 0 0;font-size:12px;color:#94a3b8;">Skillinf &mdash; Learn &bull; Build &bull; Grow</p>
              </div>
            </div>
          `;

          await sendMail({
            to:      studentEmail,
            subject: 'Action Required: Please Resubmit Your Resume Drive Link - Skillinf',
            html:    htmlBody,
            text:    textBody,
          });
          mailSent = true;
          console.log('[Resume Verify] Rejected email sent to:', studentEmail);
        } catch (mailErr) {
          mailSent = false;
          console.error('[Resume Verify] Rejected email FAILED for', studentEmail, ':', mailErr);
        }
      }
    }

    const baseMsg =
      action === 'verify'
        ? 'Resume verified — dashboard credentials generated and student approved.'
        : 'Marked as unverified — student will need to resubmit a public resume link.';
    const mailNote = studentEmail
      ? mailSent
        ? ' Email sent to student.'
        : ' Email could not be sent — check server logs.'
      : ' No email on record — email not sent.';

    return NextResponse.json({ success: true, message: baseMsg + mailNote });
  } catch (e) {
    console.error('[PATCH /api/resume-verify]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
