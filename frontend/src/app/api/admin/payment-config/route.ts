import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdminKey } from '@/lib/security';
import { getAuthUser } from '@/lib/auth';
import { resolveUserPaymentConfig } from '@/lib/paymentPricing';

export const dynamic = 'force-dynamic';

/* GET — fetch effective prices for the signed-in student (or common prices if unauthenticated) */
export async function GET() {
  try {
    const [db, auth] = await Promise.all([getDatabase(), getAuthUser()]);
    const config = await resolveUserPaymentConfig(db, auth?.userId ?? null);
    return NextResponse.json(
      { success: true, config },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (e) {
    console.error('[GET /api/admin/payment-config]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

/* PUT — admin updates prices */
export async function PUT(req: Request) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  try {
    const { eCertPrice, eCertDiscount, physicalCertPrice, physicalCertDiscount } = await req.json();
    if (
      typeof eCertPrice !== 'number' || !Number.isFinite(eCertPrice) || eCertPrice < 1 ||
      typeof physicalCertPrice !== 'number' || !Number.isFinite(physicalCertPrice) || physicalCertPrice < 1
    ) {
      return NextResponse.json({ success: false, message: 'Invalid prices.' }, { status: 400 });
    }
    const eDisc = typeof eCertDiscount === 'number' && Number.isFinite(eCertDiscount)
      ? Math.min(99, Math.max(0, eCertDiscount)) : 0;
    const pDisc = typeof physicalCertDiscount === 'number' && Number.isFinite(physicalCertDiscount)
      ? Math.min(99, Math.max(0, physicalCertDiscount)) : 0;

    const db = await getDatabase();
    await db.collection('payment_config').updateOne(
      { _id: 'prices' as unknown as import('mongodb').ObjectId },
      {
        $set: {
          eCertPrice,
          eCertDiscount: eDisc,
          physicalCertPrice,
          physicalCertDiscount: pDisc,
          updatedAt: new Date(),
        },
      },
      { upsert: true },
    );
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[PUT /api/admin/payment-config]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
