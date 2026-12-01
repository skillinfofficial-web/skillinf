import { NextRequest, NextResponse } from 'next/server';
import { isValidImageMagicBytes, requireAdminKey } from '@/lib/security';

// Converts the uploaded image to a base64 data URL and returns it.
export async function POST(req: NextRequest) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  try {
    const formData = await req.formData();
    const file     = formData.get('file') as File | null;
    if (!file)
      return NextResponse.json({ success: false, message: 'No file provided.' }, { status: 400 });

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type))
      return NextResponse.json({ success: false, message: 'Only JPEG, PNG, or WebP images are allowed.' }, { status: 400 });

    const MAX_BYTES = 4 * 1024 * 1024;
    if (file.size > MAX_BYTES)
      return NextResponse.json({ success: false, message: 'Image must be under 4 MB.' }, { status: 400 });

    const rawBytes = new Uint8Array(await file.arrayBuffer());
    if (!isValidImageMagicBytes(rawBytes, file.type))
      return NextResponse.json({ success: false, message: 'Invalid image file signature.' }, { status: 400 });

    const base64  = Buffer.from(rawBytes).toString('base64');
    const dataUrl = `data:${file.type};base64,${base64}`;

    return NextResponse.json({ success: true, url: dataUrl });
  } catch (e) {
    console.error('[POST /api/event-certificates/upload-template]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
