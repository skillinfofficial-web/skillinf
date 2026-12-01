import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';

// GET — all registered users with their full progress data
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'applications' });
  if ('error' in auth) return auth.error;

  try {
    const db = await getDatabase();
    const users = await db.collection('users')
      .find({})
      .project({
        internId: 1,
        name: 1, email: 1, domain: 1,
        mobileNumber: 1,
        resumeverify: 1,
        linkedinVerified: 1,
        steps: 1,
        paymentDone: 1,
        'physicalCertificate.paid': 1,
        createdAt: 1,
        collegeUniversity: 1,
        startDate: 1,
        endDate: 1,
      })
      .sort({ createdAt: -1 })
      .toArray();

    return NextResponse.json({
      success: true,
      users: users.map(u => ({
        id:               u._id.toString(),
        internId:         (u.internId as string) ?? null,
        name:             u.name ?? '—',
        email:            u.email ?? '—',
        mobile:           u.mobileNumber ?? '',
        domain:           u.domain ?? '—',
        college:          u.collegeUniversity ?? null,
        resumeVerified:   u.resumeverify === true,
        linkedinVerified: u.linkedinVerified === true,
        step1:            u.steps?.step1 === true,
        step2:            u.steps?.step2 === true,
        step3:            u.steps?.step3 === true,
        step4:            u.steps?.step4 === true,
        eCertPaid:        u.paymentDone === true,
        physicalCertPaid: u.physicalCertificate?.paid === true,
        createdAt:        u.createdAt ?? null,
        startDate:        u.startDate  ?? null,
        endDate:          u.endDate    ?? null,
      })),
    });
  } catch (e) {
    console.error('[GET /api/applications]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

