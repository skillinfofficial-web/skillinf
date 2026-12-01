import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import { ObjectId } from 'mongodb';
import { requireAdmin } from '@/lib/adminAuth';

// ── GET /api/platforms ────────────────────────────────────────
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'platforms' });
  if ('error' in auth) return auth.error;

  try {
    const db = await getDatabase();
    const platforms = await db
      .collection('platforms')
      .find({})
      .sort({ createdAt: -1 })
      .toArray();
    return NextResponse.json({
      success: true,
      platforms: platforms.map((p) => ({ ...p, _id: p._id.toString() })),
    });
  } catch (err) {
    console.error('[GET /api/platforms]', err);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// ── POST /api/platforms ───────────────────────────────────────
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'platforms', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const { name, image } = await req.json();
    if (!name?.trim())
      return NextResponse.json({ success: false, message: 'Platform name is required.' }, { status: 400 });
    if (!image || typeof image !== 'string' || image.length > 6 * 1024 * 1024 ||
        (!/^data:image\/(webp|png|jpeg);base64,/i.test(image) && !/^https?:\/\//i.test(image)))
      return NextResponse.json({ success: false, message: 'Valid platform image is required.' }, { status: 400 });

    const db = await getDatabase();
    const now = new Date();
    const result = await db.collection('platforms').insertOne({
      name: name.trim(),
      image,          // base64 WebP string
      createdAt: now,
      updatedAt: now,
    });
    return NextResponse.json({ success: true, id: result.insertedId.toString(), message: 'Platform added successfully.' });
  } catch (err) {
    console.error('[POST /api/platforms]', err);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// ── DELETE /api/platforms ─────────────────────────────────────
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req, { pageKey: 'platforms', requireEdit: true });
  if ('error' in auth) return auth.error;

  try {
    const { id } = await req.json();
    if (!id || !ObjectId.isValid(String(id)))
      return NextResponse.json({ success: false, message: 'Valid ID is required.' }, { status: 400 });
    const db = await getDatabase();
    const result = await db.collection('platforms').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0)
      return NextResponse.json({ success: false, message: 'Platform not found.' }, { status: 404 });
    return NextResponse.json({ success: true, message: 'Platform deleted.' });
  } catch (err) {
    console.error('[DELETE /api/platforms]', err);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
