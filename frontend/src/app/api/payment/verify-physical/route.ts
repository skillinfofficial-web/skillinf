import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';
import { sendMail } from '@/lib/mailer';
import { escapeHtml } from '@/lib/security';

const CF_BASE =
  process.env.CASHFREE_ENV === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

export async function POST(req: Request) {
  try {
    const auth = await getAuthUser();
    if (!auth) return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });

    const { orderId, address, mobile, district, pincode } = await req.json();
    if (!orderId || typeof orderId !== 'string' || !address || !mobile || !district || !pincode) {
      return NextResponse.json({ success: false, message: 'Missing required fields.' }, { status: 400 });
    }

    const appId     = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;
    if (!appId || !secretKey) return NextResponse.json({ success: false, message: 'Cashfree not configured.' }, { status: 500 });

    const db = await getDatabase();
    const orderDoc = await db.collection('payment_orders').findOne({ orderId: orderId.trim() });
    if (!orderDoc || orderDoc.userId !== auth.userId || orderDoc.itemType !== 'physical-certificate') {
      return NextResponse.json({ success: false, message: 'Order not found for this account.' }, { status: 404 });
    }
    if (orderDoc.status === 'PAID') {
      return NextResponse.json({ success: false, message: 'This order has already been verified.' }, { status: 409 });
    }

    /* Verify payment with Cashfree — strictly PAID only */
    const cfRes  = await fetch(`${CF_BASE}/orders/${encodeURIComponent(orderId.trim())}`, {
      headers: { 'x-client-id': appId, 'x-client-secret': secretKey, 'x-api-version': '2023-08-01' },
    });
    const cfData = await cfRes.json();
    const paidAmount = Number(cfData.order_amount ?? 0);
    if (!cfRes.ok || cfData.order_status !== 'PAID' || paidAmount < Number(orderDoc.expectedAmount)) {
      return NextResponse.json({
        success: false,
        message: `Payment not confirmed. Status: ${cfData.order_status ?? 'UNKNOWN'}`,
      }, { status: 402 });
    }

    const registeredAt = new Date();
    const claimed = await db.collection('payment_orders').findOneAndUpdate(
      { orderId: orderId.trim(), userId: auth.userId, status: { $ne: 'PAID' } },
      { $set: { status: 'PAID', verifiedAt: registeredAt, gatewayAmount: paidAmount } },
    );
    if (!claimed) {
      return NextResponse.json({ success: false, message: 'This order has already been verified.' }, { status: 409 });
    }

    const user = await db.collection('users').findOne({ _id: new ObjectId(auth.userId) });

    const registeredAtIST = registeredAt.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
    await db.collection('users').updateOne(
      { _id: new ObjectId(auth.userId) },
      {
        $set: {
          physicalCertificate: {
            address: address.trim(),
            mobile:  mobile.trim(),
            district: district.trim(),
            pincode: pincode.trim(),
            paid: true,
            orderId: orderId.trim(),
            registeredAt,
            registeredAtIST,
          },
          paymentDone:          true,
          certificateUnlocked:  true,
        },
      },
    );

    const istTime = registeredAtIST;
    const userName  = (user?.name  as string) || 'Unknown';
    const userEmail = (user?.email as string) || 'Unknown';

    try {
      await sendMail({
        to: ['arunkumar.s202006@gmail.com', 'skillinfofficial@gmail.com'],
        subject: `New Physical Certificate Request — ${userName}`,
        html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;background:#f9f9f9;border:1px solid #e0e0e0;border-radius:8px;overflow:hidden;">
          <div style="background:#f59e0b;padding:20px 24px;">
            <h2 style="color:#fff;margin:0;font-size:20px;">New Physical Certificate Request</h2>
            <p style="color:#fff;margin:6px 0 0;font-size:13px;opacity:0.9;">Payment confirmed — ship the certificate to the address below</p>
          </div>
          <div style="padding:24px;background:#fff;">
            <table style="width:100%;border-collapse:collapse;font-size:15px;">
              <tr>
                <td style="padding:10px 0;color:#555;width:130px;"><strong>Name</strong></td>
                <td style="padding:10px 0;color:#222;">${escapeHtml(userName)}</td>
              </tr>
              <tr style="background:#f5f5f5;">
                <td style="padding:10px 8px;color:#555;"><strong>Email</strong></td>
                <td style="padding:10px 8px;color:#222;">${escapeHtml(userEmail)}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;color:#555;"><strong>Mobile</strong></td>
                <td style="padding:10px 0;color:#222;">${escapeHtml(mobile.trim())}</td>
              </tr>
              <tr style="background:#f5f5f5;">
                <td style="padding:10px 8px;color:#555;"><strong>Address</strong></td>
                <td style="padding:10px 8px;color:#222;">${escapeHtml(address.trim())}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;color:#555;"><strong>District</strong></td>
                <td style="padding:10px 0;color:#222;">${escapeHtml(district.trim())}</td>
              </tr>
              <tr style="background:#f5f5f5;">
                <td style="padding:10px 8px;color:#555;"><strong>Pincode</strong></td>
                <td style="padding:10px 8px;color:#222;">${escapeHtml(pincode.trim())}</td>
              </tr>
              <tr>
                <td style="padding:10px 0;color:#555;"><strong>Order ID</strong></td>
                <td style="padding:10px 0;color:#222;font-family:monospace;">${escapeHtml(orderId.trim())}</td>
              </tr>
              <tr style="background:#f5f5f5;">
                <td style="padding:10px 8px;color:#555;"><strong>Time</strong></td>
                <td style="padding:10px 8px;color:#222;">${escapeHtml(istTime)} IST</td>
              </tr>
            </table>
            <div style="margin-top:24px;padding:12px 16px;background:#fff8e1;border-left:4px solid #f59e0b;border-radius:4px;font-size:14px;color:#333;">
              Ship the physical certificate to the address above.
            </div>
            <div style="margin-top:16px;text-align:center;">
              <a href="https://Skillinf-backend.onrender.com/admin/physical-certificates"
                 style="display:inline-block;background:#f59e0b;color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:700;font-size:14px;">
                View in Admin Panel →
              </a>
            </div>
          </div>
          <div style="padding:12px 24px;background:#f0f0f0;font-size:12px;color:#888;text-align:center;">
            Skillinf — Automated Notification System
          </div>
        </div>
      `,
        type: 'physical_certificate_request',
      });
    } catch (err) {
      console.error('[PhysicalCert Notify Email]', err);
    }

    return NextResponse.json({ success: true, message: 'Physical certificate registered! It will be delivered to your address within 2–3 days.' });
  } catch (e) {
    console.error('[POST /api/payment/verify-physical]', e);
    return NextResponse.json({ success: false, message: 'Verification error.' }, { status: 500 });
  }
}
