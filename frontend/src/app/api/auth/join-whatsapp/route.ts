import { NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { getAuthUser } from '@/lib/auth';
import { ObjectId } from 'mongodb';

export async function POST(req: Request) {
  try {
    const auth = await getAuthUser();
    const db = await getDatabase();
    const now = new Date();
    const updatedAtIST = now.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: true,
    });

    if (auth) {
      await db.collection('users').updateMany(
        { email: auth.email },
        { $set: { hasJoinedWhatsapp: true, updatedAt: now, updatedAtIST } },
      );
      return NextResponse.json({ success: true });
    }

    // Allow marking hasJoinedWhatsapp right after Sign-Up (before resume verification / login)
    let userId: string | undefined;
    try {
      const body = await req.json();
      userId = typeof body?.userId === 'string' ? body.userId.trim() : undefined;
    } catch {
      userId = undefined;
    }

    if (!userId) {
      return NextResponse.json({ success: false, message: 'Unauthorized.' }, { status: 401 });
    }

    let objId: ObjectId;
    try {
      objId = new ObjectId(userId);
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid user ID.' }, { status: 400 });
    }

    await db.collection('users').updateOne(
      { _id: objId },
      { $set: { hasJoinedWhatsapp: true, updatedAt: now, updatedAtIST } },
    );

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[POST /api/auth/join-whatsapp]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
