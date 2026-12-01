import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdmin } from '@/lib/adminAuth';

const SETTINGS_ID = 'global' as unknown as import('mongodb').ObjectId;
const DEFAULTS = {
  maintenanceMode: false,
  maintenanceMessage: 'We are currently performing scheduled maintenance. We\'ll be back shortly!\n\nFor urgent queries, contact us at support@skillinf.in',
};

// GET — fetch current site settings (public read-only for frontend maintenance proxy)
export async function GET() {
  try {
    const db  = await getDatabase();
    const doc = await db.collection('site_settings').findOne({ _id: SETTINGS_ID });
    return NextResponse.json({
      success: true,
      settings: {
        maintenanceMode: doc?.maintenanceMode === true,
        maintenanceMessage: typeof doc?.maintenanceMessage === 'string'
          ? doc.maintenanceMessage
          : DEFAULTS.maintenanceMessage,
      },
    });
  } catch (e) {
    console.error('[GET /api/site-settings]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// PUT — admin updates site settings
export async function PUT(req: NextRequest) {
  const auth = await requireAdmin(req);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json() as Partial<typeof DEFAULTS>;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body.maintenanceMode === 'boolean') {
      update.maintenanceMode = body.maintenanceMode;
    }
    if (typeof body.maintenanceMessage === 'string') {
      update.maintenanceMessage = body.maintenanceMessage.slice(0, 2000);
    }

    const db = await getDatabase();
    await db.collection('site_settings').updateOne(
      { _id: SETTINGS_ID },
      { $set: update },
      { upsert: true },
    );
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[PUT /api/site-settings]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
