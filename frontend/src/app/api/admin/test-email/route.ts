import { NextResponse } from 'next/server';
import { sendMail } from '@/lib/mailer';
import { requireAdminKey } from '@/lib/security';

/**
 * GET /api/admin/test-email
 * Protected diagnostic endpoint — requires x-admin-key.
 */
export async function GET(req: Request) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const apiKeySet = !!process.env.RESEND_API_KEY;
  if (!apiKeySet) {
    return NextResponse.json({
      success: false,
      error: 'RESEND_API_KEY environment variable is NOT set on this Worker.',
    }, { status: 500 });
  }

  try {
    const now = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    await sendMail({
      to: ['arunkumar.s202006@gmail.com', 'skillinfofficial@gmail.com'],
      subject: `Skillinf Email Test — ${now} IST`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:32px;background:#f0fdf4;border:2px solid #86efac;border-radius:12px;">
          <h2 style="color:#166534;margin:0 0 16px;">Test Email — Resend is working!</h2>
          <p style="color:#374151;font-size:15px;">
            This is a diagnostic test email sent from <strong>Skillinf</strong> at <strong>${now} IST</strong>.
          </p>
          <p style="color:#6b7280;font-size:12px;margin-top:24px;">
            Skillinf — Automated Notification System
          </p>
        </div>
      `,
      type: 'test',
    });

    return NextResponse.json({
      success: true,
      message: 'Test email sent.',
      sentAt: now,
    });
  } catch (err) {
    console.error('[test-email] FAILED:', err);
    return NextResponse.json({
      success: false,
      error: 'Failed to send test email.',
    }, { status: 500 });
  }
}
