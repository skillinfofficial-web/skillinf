import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';
import { normalizeCollegeName } from '@/lib/paymentCustomRules';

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

    // Deduplicate colleges case-insensitively (preferring well-capitalized casing when duplicates exist)
    const collegeMap = new Map<string, string>();
    for (const raw of rawColleges as unknown[]) {
      if (typeof raw !== 'string') continue;
      const cleaned = raw.trim().replace(/\s+/g, ' ');
      const norm = normalizeCollegeName(cleaned);
      if (!norm) continue;
      const existing = collegeMap.get(norm);
      if (!existing) {
        collegeMap.set(norm, cleaned);
      } else {
        const capScore = (s: string) => (s.match(/[A-Z]/g) || []).length;
        // Prefer mixed/title case over all-lowercase or all-uppercase noise
        const isAllUpper = (s: string) => s === s.toUpperCase() && s !== s.toLowerCase();
        if (isAllUpper(existing) && !isAllUpper(cleaned)) {
          collegeMap.set(norm, cleaned);
        } else if (!isAllUpper(cleaned) && capScore(cleaned) > capScore(existing)) {
          collegeMap.set(norm, cleaned);
        }
      }
    }
    const colleges = Array.from(collegeMap.values()).sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' }),
    );

    const customRules = rulesDocs.map((r) => {
      const legacySingle = typeof r.collegeName === 'string' && r.collegeName.trim() ? [r.collegeName.trim()] : [];
      const collegeNames = Array.isArray(r.collegeNames) && r.collegeNames.length > 0
        ? (r.collegeNames as string[])
        : legacySingle;
      return {
        _id: r._id.toString(),
        targetType: r.targetType as 'college' | 'email',
        label: (r.label as string) || '',
        collegeName: collegeNames[0] || '',
        collegeNames,
        emails: Array.isArray(r.emails) ? (r.emails as string[]) : [],
        eCertPrice: Number(r.eCertPrice ?? DEFAULT_CONFIG.eCertPrice),
        eCertDiscount: Number(r.eCertDiscount ?? 0),
        physicalCertPrice: Number(r.physicalCertPrice ?? DEFAULT_CONFIG.physicalCertPrice),
        physicalCertDiscount: Number(r.physicalCertDiscount ?? 0),
        active: r.active !== false,
        createdAt: r.createdAt ?? null,
        updatedAt: r.updatedAt ?? null,
      };
    });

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
