import { NextRequest, NextResponse } from 'next/server';
import { ObjectId } from 'mongodb';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';
import {
  sanitizeCollegesList,
  sanitizeEmailsList,
  validatePricingPayload,
} from '@/lib/paymentCustomRules';

// PUT — update an existing college-based or email-based pricing rule
export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(req, { pageKey: 'payments', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid rule ID.' }, { status: 400 });
    }
    const objId = new ObjectId(id);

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
    const existing = await db.collection('payment_custom_rules').findOne({ _id: objId });
    if (!existing) {
      return NextResponse.json({ success: false, message: 'Custom rule not found.' }, { status: 404 });
    }

    const customLabel = typeof body.label === 'string' ? body.label.trim().slice(0, 120) : '';
    const now = new Date();

    if (targetType === 'college') {
      const { collegeNames, collegeNormalizedList } = sanitizeCollegesList(body.collegeNames, body.collegeName);
      if (collegeNormalizedList.length === 0) {
        return NextResponse.json({ success: false, message: 'Please select or enter at least one college name.' }, { status: 400 });
      }

      const duplicate = await db.collection('payment_custom_rules').findOne({
        _id: { $ne: objId },
        targetType: 'college',
        $or: [
          { collegeNormalizedList: { $in: collegeNormalizedList } },
          { collegeNormalized: { $in: collegeNormalizedList } },
        ],
      });
      if (duplicate) {
        return NextResponse.json(
          { success: false, message: `One or more selected colleges already belong to rule "${duplicate.label || duplicate.collegeName}".` },
          { status: 409 },
        );
      }

      const $set = {
        targetType: 'college' as const,
        label: customLabel || (collegeNames.length === 1 ? collegeNames[0] : `${collegeNames.length} Colleges`),
        collegeName: collegeNames[0],
        collegeNormalized: collegeNormalizedList[0],
        collegeNames,
        collegeNormalizedList,
        emails: [],
        ...pricing,
        active: body.active !== false,
        updatedAt: now,
      };
      await db.collection('payment_custom_rules').updateOne({ _id: objId }, { $set });
      return NextResponse.json({ success: true, rule: { ...$set, _id: id, createdAt: existing.createdAt ?? null } });
    }

    const { emails } = sanitizeEmailsList(body.emails);
    if (emails.length === 0) {
      return NextResponse.json(
        { success: false, message: 'Please provide at least one valid student email address.' },
        { status: 400 },
      );
    }

    const $set = {
      targetType: 'email' as const,
      label: customLabel || `${emails.length} Student Email${emails.length > 1 ? 's' : ''}`,
      collegeName: '',
      collegeNormalized: '',
      emails,
      ...pricing,
      active: body.active !== false,
      updatedAt: now,
    };
    await db.collection('payment_custom_rules').updateOne({ _id: objId }, { $set });
    return NextResponse.json({ success: true, rule: { ...$set, _id: id, createdAt: existing.createdAt ?? null } });
  } catch (e) {
    console.error('[PUT /api/payment-config/rules/[id]]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// DELETE — remove a custom pricing rule
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdmin(req, { pageKey: 'payments', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const { id } = await context.params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid rule ID.' }, { status: 400 });
    }

    const db = await getDatabase();
    const result = await db.collection('payment_custom_rules').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return NextResponse.json({ success: false, message: 'Custom rule not found.' }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[DELETE /api/payment-config/rules/[id]]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
