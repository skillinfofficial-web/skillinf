import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { requireAdminKey } from '@/lib/security';

export async function GET() {
  try {
    const db = await getDatabase();
    // Omit participant and prize email arrays from public catalog response
    const docs = await db.collection('event_certificates')
      .find({}, { projection: { participants: 0, prizes: 0 } })
      .sort({ createdAt: -1 })
      .toArray();
    return NextResponse.json({
      success: true,
      data: docs.map(d => ({ ...d, _id: d._id.toString() })),
    });
  } catch (e) {
    console.error('[GET /api/event-certificates]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  try {
    const body = await req.json();
    const { programId, programName, templates, participants, prizes, contents } = body;
    if (!programId || !Array.isArray(templates) || !Array.isArray(participants)) {
      return NextResponse.json({ success: false, message: 'Invalid payload.' }, { status: 400 });
    }
    const db = await getDatabase();
    const now = new Date();
    const result = await db.collection('event_certificates').insertOne({
      programId: String(programId).trim(),
      programName: typeof programName === 'string' ? programName.trim() : '',
      templates,
      participants,
      prizes: Array.isArray(prizes) ? prizes : [],
      contents: Array.isArray(contents) ? contents : [],
      createdAt: now,
      updatedAt: now,
    });
    return NextResponse.json({ success: true, id: result.insertedId.toString() });
  } catch (e) {
    console.error('[POST /api/event-certificates]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
