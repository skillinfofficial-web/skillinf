import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

const CF_BASE =
  process.env.CASHFREE_ENV === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const {
      name, email, mobile, mode,
      startDate, endDate,
      itemName, itemType, itemId,
      paymentId,
    } = body;

    if (!name || !email || !mobile || !mode || !startDate || !endDate || !paymentId) {
      return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 });
    }

    const appId     = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;
    if (!appId || !secretKey) {
      return NextResponse.json({ success: false, message: 'Payment gateway not configured.' }, { status: 500 });
    }

    const db = await getDatabase();
    const orderId = String(paymentId).trim();
    const orderDoc = await db.collection('payment_orders').findOne({ orderId });
    if (!orderDoc || (orderDoc.itemType !== 'internship' && orderDoc.itemType !== 'program')) {
      return NextResponse.json({ success: false, message: 'Invalid order.' }, { status: 404 });
    }
    if (orderDoc.status === 'PAID') {
      return NextResponse.json({ success: false, message: 'Order already recorded.' }, { status: 409 });
    }

    const cfRes = await fetch(`${CF_BASE}/orders/${encodeURIComponent(orderId)}`, {
      headers: {
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
      },
    });
    const cfData = await cfRes.json();
    const paidAmount = Number(cfData.order_amount ?? 0);
    if (!cfRes.ok || cfData.order_status !== 'PAID' || paidAmount < Number(orderDoc.expectedAmount)) {
      return NextResponse.json({ success: false, message: 'Payment not confirmed.' }, { status: 402 });
    }

    const now = new Date();
    const claimed = await db.collection('payment_orders').findOneAndUpdate(
      { orderId, status: { $ne: 'PAID' } },
      { $set: { status: 'PAID', verifiedAt: now, gatewayAmount: paidAmount } },
    );
    if (!claimed) {
      return NextResponse.json({ success: false, message: 'Order already recorded.' }, { status: 409 });
    }

    const doc = {
      name:      String(name).trim(),
      email:     String(email).trim().toLowerCase(),
      mobile:    String(mobile).trim(),
      mode:      orderDoc.mode ?? mode,
      startDate,
      endDate,
      itemName:  orderDoc.itemName || itemName,
      itemType:  orderDoc.itemType || itemType,
      itemId,
      amount:    paidAmount,
      paymentId: orderId,
      createdAt: now,
    };

    const result = await db.collection('payment').insertOne(doc);

    return NextResponse.json({ success: true, id: result.insertedId });
  } catch (err) {
    console.error('[POST /api/payment/save]', err);
    return NextResponse.json({ success: false, message: 'Database error' }, { status: 500 });
  }
}
