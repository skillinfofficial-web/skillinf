import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';

// GET — returns current counts for new applications and physical cert requests
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ('error' in auth) return auth.error;

  try {
    const db = await getDatabase();
    const [applicationCount, physicalCertCount, linkedinPendingCount] = await Promise.all([
      db.collection('users').countDocuments({}),
      db.collection('users').countDocuments({ 'physicalCertificate.paid': true }),
      db.collection('users').countDocuments({ linkedinVerified: 'pending' }),
    ]);

    return NextResponse.json({
      success: true,
      counts: { applicationCount, physicalCertCount, linkedinPendingCount },
    });
  } catch (e) {
    console.error('[GET /api/notifications]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
