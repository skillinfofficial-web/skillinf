import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';
import {
  sanitizeCollegesList,
  sanitizeEmailsList,
  validatePricingPayload,
} from '@/lib/paymentCustomRules';

// POST — create a new college-based or email-based pricing rule
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'payments', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const targetType = body.targetType === 'college' || body.targetType === 'email' ? body.targetType : null;
    if (!targetType) {
      return NextResponse.json({ success: false, message: 'Target type must be college or email.' }, { status: 400 });
    }

    const pricing = validatePricingPayload(body);
    if ('error' in pricing) {
      return NextResponse.json({ success: false, message: pricing.error }, { status: 400 });
    }

    const db = await getDatabase();
    const now = new Date();
    const customLabel = typeof body.label === 'string' ? body.label.trim().slice(0, 120) : '';

    if (targetType === 'college') {
      const { collegeNames, collegeNormalizedList } = sanitizeCollegesList(body.collegeNames, body.collegeName);
      if (collegeNormalizedList.length === 0) {
        return NextResponse.json({ success: false, message: 'Please select or enter at least one college name.' }, { status: 400 });
      }

      const duplicate = await db.collection('payment_custom_rules').findOne({
        targetType: 'college',
        $or: [
          { collegeNormalizedList: { $in: collegeNormalizedList } },
          { collegeNormalized: { $in: collegeNormalizedList } },
        ],
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, message: `One or more selected colleges already belong to rule "${duplicate.label || duplicate.collegeName}". Please edit that rule instead.` },
          { status: 409 },
        );
      }

      const doc = {
        targetType: 'college' as const,
        label: customLabel || (collegeNames.length === 1 ? collegeNames[0] : `${collegeNames.length} Colleges`),
        collegeName: collegeNames[0],
        collegeNormalized: collegeNormalizedList[0],
        collegeNames,
        collegeNormalizedList,
        emails: [],
        ...pricing,
        active: body.active !== false,
        createdAt: now,
        updatedAt: now,
      };
      const result = await db.collection('payment_custom_rules').insertOne(doc);
      return NextResponse.json({
        success: true,
        rule: { ...doc, _id: result.insertedId.toString() },
      }, { status: 201 });
    }

    // Email-based rule
    const { emails } = sanitizeEmailsList(body.emails);
    if (emails.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Please provide at least one valid student email address.' },
        { status: 400 },
      );
    }

    const doc = {
      targetType: 'email' as const,
      label: customLabel || `${emails.length} Student Email${emails.length > 1 ? 's' : ''}`,
      collegeName: '',
      collegeNormalized: '',
      emails,
      ...pricing,
      active: body.active !== false,
      createdAt: now,
      updatedAt: now,
    };
    const result = await db.collection('payment_custom_rules').insertOne(doc);
    return NextResponse.json({
      success: true,
      rule: { ...doc, _id: result.insertedId.toString() },
    }, { status: 201 });
  } catch (e) {
    console.error('[POST /api/payment-config/rules]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
