import { NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';

const CF_BASE =
  process.env.CASHFREE_ENV === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

export async function POST(req: Request) {
  try {
    const auth = await getAuthUser();
    if (!auth) {
      return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });
    }

    const { orderId } = await req.json();
    if (!orderId || typeof orderId !== 'string') {
      return NextResponse.json({ success: false, message: 'orderId required.' }, { status: 400 });
    }

    const appId     = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;

    if (!appId || !secretKey) {
      return NextResponse.json(
        { success: false, message: 'Cashfree keys not configured.' },
        { status: 500 },
      );
    }

    const db = await getDatabase();
    const orderDoc = await db.collection('payment_orders').findOne({ orderId: orderId.trim() });
    if (!orderDoc || orderDoc.userId !== auth.userId || orderDoc.itemType !== 'certificate') {
      return NextResponse.json({ success: false, message: 'Order not found for this account.' }, { status: 404 });
    }
    if (orderDoc.status === 'PAID') {
      return NextResponse.json({ success: false, message: 'This order has already been verified.' }, { status: 409 });
    }

    // 1 — Fetch order status from Cashfree
    const cfRes = await fetch(`${CF_BASE}/orders/${encodeURIComponent(orderId.trim())}`, {
      headers: {
        'x-client-id':     appId,
        'x-client-secret': secretKey,
        'x-api-version':   '2023-08-01',
      },
    });

    const cfData = await cfRes.json();

    // 2 — Require strictly PAID status (never accept ACTIVE / unpaid orders) and exact/sufficient amount
    const paidAmount = Number(cfData.order_amount ?? 0);
    if (!cfRes.ok || cfData.order_status !== 'PAID' || paidAmount < Number(orderDoc.expectedAmount)) {
      return NextResponse.json({
        success: false,
        message: `Payment not confirmed. Status: ${cfData.order_status ?? 'UNKNOWN'}`,
      }, { status: 402 });
    }

    const now = new Date();
    // 3 — Atomically claim this order so it cannot be replayed
    const claimed = await db.collection('payment_orders').findOneAndUpdate(
      { orderId: orderId.trim(), userId: auth.userId, status: { $ne: 'PAID' } },
      { $set: { status: 'PAID', verifiedAt: now, gatewayAmount: paidAmount } },
    );
    if (!claimed) {
      return NextResponse.json({ success: false, message: 'This order has already been verified.' }, { status: 409 });
    }

    const nowIST = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });
    await db.collection('users').updateOne(
      { _id: new ObjectId(auth.userId) },
      {
        $set: {
          paymentDone:         true,
          certificateUnlocked: true,
          eCertPaidAt:         now,
          eCertPaidAtIST:      nowIST,
          eCertOrderId:        orderId.trim(),
          updatedAt:           now,
          updatedAtIST:        nowIST,
        },
      },
    );

    // 4 — Atomically increment usedCount only on the server-validated offerCode attached to this order
    if (orderDoc.offerCode && typeof orderDoc.offerCode === 'string') {
      await db.collection('offerCodes').updateOne(
        {
          code: orderDoc.offerCode,
          active: true,
          $or: [
            { limitType: { $ne: 'count' } },
            { maxCount: { $exists: false } },
            { $expr: { $lt: ['$usedCount', '$maxCount'] } },
          ],
        },
        { $inc: { usedCount: 1 } },
      );
    }

    return NextResponse.json({ success: true, message: 'Payment verified. Certificate unlocked!' });
  } catch (e) {
    console.error('[POST /api/payment/verify]', e);
    return NextResponse.json({ success: false, message: 'Verification error' }, { status: 500 });
  }
}
