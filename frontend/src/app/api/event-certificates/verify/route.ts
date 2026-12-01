import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';

export async function POST(req: NextRequest) {
  try {
    const { certId, email } = await req.json();
    if (!certId || !email || !ObjectId.isValid(String(certId))) {
      return NextResponse.json({ success: false, message: 'Invalid certId or email.' }, { status: 400 });
    }

    const db = await getDatabase();
    const doc = await db.collection('event_certificates').findOne({ _id: new ObjectId(String(certId)) });
    if (!doc) {
      return NextResponse.json({ success: false, message: 'Event not found.' }, { status: 404 });
    }

    const normalised = email.trim().toLowerCase();

    // Check prizes first (higher precedence)
    const prize = (doc.prizes as Array<{ label: string; email: string; templateIndex: number }> | undefined)
      ?.find(p => p.email.trim().toLowerCase() === normalised);

    if (prize) {
      return NextResponse.json({
        success: true,
        found: true,
        tier: prize.label,
        templateIndex: prize.templateIndex,
        eventName: doc.programName,
        message: `Congratulations! You participated in ${doc.programName} and received the ${prize.label}.`,
      });
    }

    // Check participants
    const isParticipant = (doc.participants as string[] | undefined)
      ?.some(e => e.trim().toLowerCase() === normalised);

    if (isParticipant) {
      return NextResponse.json({
        success: true,
        found: true,
        tier: 'Participant',
        templateIndex: 0,
        eventName: doc.programName,
        message: `Congratulations! You participated in ${doc.programName} and received a Participation Certificate.`,
      });
    }

    return NextResponse.json({
      success: true,
      found: false,
      message: 'This email is not registered for this event.',
    });
  } catch (e) {
    console.error('[POST /api/event-certificates/verify]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

