import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';

export const dynamic = 'force-dynamic';

// GET — all users who completed e-certificate payment (or unlocked certificate)
export async function GET() {
  try {
    const db = await getDatabase();
    const users = await db.collection('users')
      .find({ $or: [{ paymentDone: true }, { certificateUnlocked: true, paymentDone: { $ne: false } }] })
      .project({
        name: 1,
        email: 1,
        mobileNumber: 1,
        domain: 1,
        startDate: 1,
        endDate: 1,
        paymentDone: 1,
        certificateUnlocked: 1,
        eCertPaidAt: 1,
        eCertOrderId: 1,
        updatedAt: 1,
        createdAt: 1,
      })
      .sort({ eCertPaidAt: -1, updatedAt: -1, createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      users: users.map(u => ({
        id:                  u._id.toString(),
        name:                (u.name as string) ?? '—',
        email:               (u.email as string) ?? '—',
        mobileNumber:        (u.mobileNumber as string) ?? '',
        domain:              (u.domain as string) ?? '—',
        startDate:           (u.startDate as string) ?? null,
        endDate:             (u.endDate as string) ?? null,
        eCertPaid:           u.paymentDone === true,
        certificateUnlocked: u.certificateUnlocked === true,
        orderId:             (u.eCertOrderId as string) ?? null,
        paidAt:              u.eCertPaidAt ?? u.updatedAt ?? u.createdAt ?? null,
        createdAt:           u.createdAt ?? null,
      })),
    });
  } catch (e) {
    return NextResponse.json({ success: false, message: String(e) }, { status: 500 });
  }
}
