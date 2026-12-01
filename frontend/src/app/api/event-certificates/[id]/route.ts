import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requireAdminKey } from '@/lib/security';

export async function GET(
  _: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid event ID.' }, { status: 400 });
    }
    const db = await getDatabase();
    // Omit participant and prize email arrays from public response
    const doc = await db.collection('event_certificates').findOne(
      { _id: new ObjectId(id) },
      { projection: { participants: 0, prizes: 0 } },
    );
    if (!doc) return NextResponse.json({ success: false, message: 'Not found' }, { status: 404 });
    return NextResponse.json({ success: true, data: { ...doc, _id: doc._id.toString() } });
  } catch (e) {
    console.error('[GET /api/event-certificates/[id]]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid event ID.' }, { status: 400 });
    }
    const body = await req.json();
    const ALLOWED = ['programId', 'programName', 'templates', 'participants', 'prizes', 'contents'] as const;
    const update: Record<string, unknown> = { updatedAt: new Date() };
    for (const k of ALLOWED) {
      if (body[k] !== undefined) update[k] = body[k];
    }

    const db = await getDatabase();
    await db.collection('event_certificates').updateOne(
      { _id: new ObjectId(id) },
      { $set: update }
    );
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[PUT /api/event-certificates/[id]]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ success: false, message: 'Invalid event ID.' }, { status: 400 });
    }
    const db = await getDatabase();
    await db.collection('event_certificates').deleteOne({ _id: new ObjectId(id) });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[DELETE /api/event-certificates/[id]]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
