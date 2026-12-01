import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  const ms = new Date(val as string | number | Date).getTime();
  return Number.isNaN(ms) ? 0 : ms;
}

// GET — all users who completed e-certificate payment (or unlocked certificate)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'e-certificate' });
  if ('error' in auth) return auth.error;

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
        'physicalCertificate.registeredAt': 1,
        updatedAt: 1,
        createdAt: 1,
      })
      .toArray();

    const mapped = users
      .map(u => {
        const physRegAt = (u.physicalCertificate as { registeredAt?: unknown } | undefined)?.registeredAt;
        const paidAt = u.eCertPaidAt ?? physRegAt ?? u.updatedAt ?? u.createdAt ?? null;
        return {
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
          paidAt,
          createdAt:           u.createdAt ?? null,
        };
      })
      .sort((a, b) => {
        const diff = toEpochMs(b.paidAt ?? b.createdAt) - toEpochMs(a.paidAt ?? a.createdAt);
        if (diff !== 0) return diff;
        const createdDiff = toEpochMs(b.createdAt) - toEpochMs(a.createdAt);
        if (createdDiff !== 0) return createdDiff;
        return b.id.localeCompare(a.id);
      });

    return NextResponse.json({
      success: true,
      users: mapped,
    });
  } catch (e) {
    console.error('[GET /api/e-certificate]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
