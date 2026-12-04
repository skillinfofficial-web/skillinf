import { ObjectId, type Db } from 'mongodb';

export interface ResolvedPaymentConfig {
  eCertPrice: number;
  eCertDiscount: number;
  physicalCertPrice: number;
  physicalCertDiscount: number;
  appliedRule: {
    type: 'email' | 'college';
    label: string;
  } | null;
}

const DEFAULT_PRICES = {
  eCertPrice: 149,
  eCertDiscount: 0,
  physicalCertPrice: 149,
  physicalCertDiscount: 0,
};

export function normalizeCollegeName(raw: unknown): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Resolves effective certificate pricing for a signed-in student.
 * Priority: 1) Student Email rule -> 2) College Name rule -> 3) Common Prices.
 */
export async function resolveUserPaymentConfig(
  db: Db,
  userId?: string | null,
): Promise<ResolvedPaymentConfig> {
  const cfg = await db
    .collection('payment_config')
    .findOne({ _id: 'prices' as unknown as import('mongodb').ObjectId });

  const common: ResolvedPaymentConfig = {
    eCertPrice: typeof cfg?.eCertPrice === 'number' ? cfg.eCertPrice : DEFAULT_PRICES.eCertPrice,
    eCertDiscount: typeof cfg?.eCertDiscount === 'number' ? cfg.eCertDiscount : DEFAULT_PRICES.eCertDiscount,
    physicalCertPrice: typeof cfg?.physicalCertPrice === 'number' ? cfg.physicalCertPrice : DEFAULT_PRICES.physicalCertPrice,
    physicalCertDiscount: typeof cfg?.physicalCertDiscount === 'number' ? cfg.physicalCertDiscount : DEFAULT_PRICES.physicalCertDiscount,
    appliedRule: null,
  };

  if (!userId || !ObjectId.isValid(userId)) {
    return common;
  }

  const user = await db.collection('users').findOne(
    { _id: new ObjectId(userId) },
    { projection: { email: 1, collegeUniversity: 1 } },
  );
  if (!user) return common;

  const userEmail = typeof user.email === 'string' ? user.email.trim().toLowerCase() : '';
  if (userEmail) {
    const emailRule = await db
      .collection('payment_custom_rules')
      .findOne(
        { targetType: 'email', active: { $ne: false }, emails: userEmail },
        { sort: { updatedAt: -1, createdAt: -1 } },
      );
    if (emailRule) {
      return {
        eCertPrice: Number(emailRule.eCertPrice ?? common.eCertPrice),
        eCertDiscount: Number(emailRule.eCertDiscount ?? 0),
        physicalCertPrice: Number(emailRule.physicalCertPrice ?? common.physicalCertPrice),
        physicalCertDiscount: Number(emailRule.physicalCertDiscount ?? 0),
        appliedRule: {
          type: 'email',
          label: (emailRule.label as string) || 'Special Student Pricing',
        },
      };
    }
  }

  const collegeNorm = normalizeCollegeName(user.collegeUniversity);
  if (collegeNorm) {
    const collegeRule = await db
      .collection('payment_custom_rules')
      .findOne(
        {
          targetType: 'college',
          active: { $ne: false },
          $or: [
            { collegeNormalizedList: collegeNorm },
            { collegeNormalized: collegeNorm },
          ],
        },
        { sort: { updatedAt: -1, createdAt: -1 } },
      );
    if (collegeRule) {
      return {
        eCertPrice: Number(collegeRule.eCertPrice ?? common.eCertPrice),
        eCertDiscount: Number(collegeRule.eCertDiscount ?? 0),
        physicalCertPrice: Number(collegeRule.physicalCertPrice ?? common.physicalCertPrice),
        physicalCertDiscount: Number(collegeRule.physicalCertDiscount ?? 0),
        appliedRule: {
          type: 'college',
          label: (collegeRule.collegeName as string) || (collegeRule.label as string) || 'College Special Pricing',
        },
      };
    }
  }

  return common;
}
