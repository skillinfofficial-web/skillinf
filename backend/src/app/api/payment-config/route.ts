import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';

const DEFAULT_CONFIG = {
  eCertPrice: 149,
  eCertDiscount: 0,
  physicalCertPrice: 149,
  physicalCertDiscount: 0,
};

// GET — fetch current common prices, custom college/email rules, and registered college list (admin only)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'payments' });
  if ('error' in auth) return auth.error;

  try {
    const db = await getDatabase();
    const [cfg, rulesDocs, rawColleges] = await Promise.all([
      db.collection('payment_config').findOne({ _id: 'prices' as unknown as import('mongodb').ObjectId }),
      db.collection('payment_custom_rules').find({}).sort({ updatedAt: -1, createdAt: -1 }).toArray(),
      db.collection('users').distinct('collegeUniversity'),
    ]);

    const colleges = Array.from(
      new Set(
        (rawColleges as unknown[])
          .filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
          .map((c) => c.trim().replace(/\s+/g, ' ')),
      ),
    ).sort((a, b) => a.localeCompare(b));

    const customRules = rulesDocs.map((r) => ({
      _id: r._id.toString(),
      targetType: r.targetType as 'college' | 'email',
      label: (r.label as string) || '',
      collegeName: (r.collegeName as string) || '',
      emails: Array.isArray(r.emails) ? (r.emails as string[]) : [],
      eCertPrice: Number(r.eCertPrice ?? DEFAULT_CONFIG.eCertPrice),
      eCertDiscount: Number(r.eCertDiscount ?? 0),
      physicalCertPrice: Number(r.physicalCertPrice ?? DEFAULT_CONFIG.physicalCertPrice),
      physicalCertDiscount: Number(r.physicalCertDiscount ?? 0),
      active: r.active !== false,
      createdAt: r.createdAt ?? null,
      updatedAt: r.updatedAt ?? null,
    }));

    return NextResponse.json({
      success: true,
      config: cfg ?? DEFAULT_CONFIG,
      customRules,
      colleges,
    });
  } catch (e) {
    console.error('[GET /api/payment-config]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// PUT — admin updates prices
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'payments', requireEdit: true });
  if ('error' in auth) return auth.error;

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
    console.error('[PUT /api/payment-config]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
