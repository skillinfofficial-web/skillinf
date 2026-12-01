import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';
import { generateRandomCode } from '@/lib/security';

const CF_BASE =
  process.env.CASHFREE_ENV === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

export async function POST(req: Request) {
  try {
    const {
      itemName,
      itemType,
      mode,
      offerCode,
      customerName,
      customerEmail,
      customerPhone,
    } = await req.json();

    const appId     = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;

    if (!appId || !secretKey) {
      return NextResponse.json(
        { error: 'Cashfree keys not configured.' },
        { status: 500 },
      );
    }

    const db = await getDatabase();
    let finalAmount = 0;
    let userId: string | null = null;
    let validatedOfferCode: string | null = null;

    if (itemType === 'certificate' || itemType === 'physical-certificate') {
      const auth = await getAuthUser();
      if (!auth) {
        return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
      }
      userId = auth.userId;

      const cfg = await db
        .collection('payment_config')
        .findOne({ _id: 'prices' as unknown as import('mongodb').ObjectId });

      if (itemType === 'certificate') {
        const base = typeof cfg?.eCertPrice === 'number' ? cfg.eCertPrice : 149;
        const disc = typeof cfg?.eCertDiscount === 'number' ? cfg.eCertDiscount : 0;
        const net = disc > 0 ? Math.max(1, Math.round(base * (1 - disc / 100))) : base;

        if (offerCode && typeof offerCode === 'string' && offerCode.trim()) {
          const codeNorm = offerCode.trim().toUpperCase();
          const oc = await db.collection('offerCodes').findOne({ code: codeNorm });
          const now = new Date();
          const validTime = oc?.limitType !== 'time' || !oc.endTime || new Date(oc.endTime) >= now;
          const validCount =
            oc?.limitType !== 'count' ||
            oc.maxCount === undefined ||
            (oc.usedCount ?? 0) < oc.maxCount;
          if (!oc || !oc.active || !validTime || !validCount) {
            return NextResponse.json({ error: 'Invalid or expired offer code.' }, { status: 400 });
          }
          validatedOfferCode = codeNorm;
          finalAmount = Math.max(1, Math.round(net * (1 - Number(oc.discountPercent) / 100)));
        } else {
          finalAmount = net;
        }
      } else {
        const base = typeof cfg?.physicalCertPrice === 'number' ? cfg.physicalCertPrice : 149;
        const disc = typeof cfg?.physicalCertDiscount === 'number' ? cfg.physicalCertDiscount : 0;
        finalAmount = disc > 0 ? Math.max(1, Math.round(base * (1 - disc / 100))) : base;
      }
    } else if (itemType === 'internship' || itemType === 'program') {
      if (mode !== 'certificate' && mode !== 'learn') {
        return NextResponse.json({ error: 'Invalid mode.' }, { status: 400 });
      }
      finalAmount = mode === 'learn' ? 499 : 149;
    } else {
      return NextResponse.json({ error: 'Invalid itemType.' }, { status: 400 });
    }

    const orderId = `Skillinf_${Date.now()}_${generateRandomCode(6)}`;

    const cfRes = await fetch(`${CF_BASE}/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-client-id': appId,
        'x-client-secret': secretKey,
        'x-api-version': '2023-08-01',
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: finalAmount,
        order_currency: 'INR',
        order_note: `${itemType}: ${String(itemName || '').slice(0, 80)}`,
        customer_details: {
          customer_id: userId ? `usr_${userId}` : `cust_${Date.now()}_${generateRandomCode(4)}`,
          customer_name: String(customerName || 'Student').slice(0, 80),
          customer_email: String(customerEmail || 'student@example.com').slice(0, 120),
          customer_phone: String(customerPhone || '').replace(/\D/g, '').slice(-10) || '9999999999',
        },
      }),
    });

    const data = await cfRes.json();

    if (!cfRes.ok || data.message) {
      return NextResponse.json(
        { error: data.message || 'Cashfree order creation failed' },
        { status: 500 },
      );
    }

    await db.collection('payment_orders').insertOne({
      orderId,
      userId,
      itemType,
      mode: mode ?? null,
      itemName: String(itemName || ''),
      expectedAmount: finalAmount,
      offerCode: validatedOfferCode,
      status: 'PENDING',
      createdAt: new Date(),
    });

    return NextResponse.json({
      orderId,
      paymentSessionId: data.payment_session_id,
    });
  } catch (err) {
    console.error('[POST /api/payment/create-order]', err);
    return NextResponse.json({ error: 'Order creation failed' }, { status: 500 });
  }
}
