import { NextRequest, NextResponse } from 'next/server';
import { getDatabase } from '@/lib/mongodb';
import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import { requireAdmin } from '@/lib/adminAuth';
import { getMasterEmail, verifyMasterPassword } from '@/app/api/admin/auth/route';

// All admin pages with their labels
export const ALL_PAGES = [
  { key: 'dashboard',            label: 'Dashboard',              path: '/admin' },
  { key: 'programs',             label: 'Programs',               path: '/admin/programs' },
  { key: 'projects',             label: 'Projects',               path: '/admin/projects' },
  { key: 'company-internships',  label: 'Company Internships',    path: '/admin/company-internships' },
  { key: 'domains',              label: 'Domains',                path: '/admin/domains' },
  { key: 'platforms',            label: 'Platforms',              path: '/admin/platforms' },
  { key: 'announcement',         label: 'Announcement Bar',       path: '/admin/announcement' },
  { key: 'event-certificates',   label: 'Event Certificates',     path: '/admin/event-certificates' },
  { key: 'applications',         label: 'Applications',           path: '/admin/applications' },
  { key: 'e-certificate',        label: 'E-Certificate',          path: '/admin/e-certificate' },
  { key: 'linkedin-verify',      label: 'Verification',           path: '/admin/linkedin-verify' },
  { key: 'physical-certs',       label: 'Physical Certificates',  path: '/admin/physical-certificates' },
  { key: 'payments',             label: 'Payments',               path: '/admin/payments' },
  { key: 'referrals',            label: 'Referrals',              path: '/admin/referrals' },
  { key: 'email-status',         label: 'Email Status',           path: '/admin/email-status' },
  { key: 'offer-codes',          label: 'Offer Codes',            path: '/admin/offer-codes' },
];

export interface PagePermission {
  key: string;
  view: boolean;
  edit: boolean;
}

export interface AdminCredential {
  _id?: string;
  label: string;
  email: string;
  passwordHash: string;
  permissions: PagePermission[];
  createdAt: Date;
  isMaster?: boolean;
}

// ── GET — list all sub-admin credentials (master admin only, without passwords)
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, { masterOnly: true });
  if ('error' in auth) return auth.error;

  try {
    const db   = await getDatabase();
    const docs = await db.collection('admin_credentials').find({}).sort({ createdAt: -1 }).toArray();
    return NextResponse.json({
      success: true,
      credentials: docs.map(d => ({
        _id:         d._id.toString(),
        label:       d.label,
        email:       d.email,
        permissions: d.permissions,
        createdAt:   d.createdAt,
      })),
      pages: ALL_PAGES,
    });
  } catch (e) {
    console.error('[GET /api/admin/credentials]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// ── POST — create a new credential (master admin + master password confirmation)
export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req, { masterOnly: true });
  if ('error' in auth) return auth.error;

  try {
    const { label, email, password, permissions, masterPassword } = await req.json();

    if (typeof masterPassword !== 'string' || !(await verifyMasterPassword(masterPassword))) {
      return NextResponse.json({ success: false, message: 'Master password incorrect.' }, { status: 403 });
    }

    if (!label?.trim())    return NextResponse.json({ success: false, message: 'Label is required.' }, { status: 400 });
    if (!email?.trim())    return NextResponse.json({ success: false, message: 'Email is required.' }, { status: 400 });
    if (typeof password !== 'string' || password.length < 8) {
      return NextResponse.json({ success: false, message: 'Password must be at least 8 characters.' }, { status: 400 });
    }

    if (email.trim().toLowerCase() === getMasterEmail()) {
      return NextResponse.json({ success: false, message: 'Cannot create credential for master email.' }, { status: 400 });
    }

    const db = await getDatabase();
    const existing = await db.collection('admin_credentials').findOne({ email: email.trim().toLowerCase() });
    if (existing) {
      return NextResponse.json({ success: false, message: 'A credential with this email already exists.' }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await db.collection('admin_credentials').insertOne({
      label: label.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      permissions: Array.isArray(permissions) ? permissions : [],
      createdAt:   new Date(),
    });

    return NextResponse.json({ success: true, message: 'Credential created successfully.' });
  } catch (e) {
    console.error('[POST /api/admin/credentials]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// ── PATCH — update permissions for an existing credential (master admin + master password)
export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin(req, { masterOnly: true });
  if ('error' in auth) return auth.error;

  try {
    const { id, permissions, masterPassword } = await req.json();
    if (typeof masterPassword !== 'string' || !(await verifyMasterPassword(masterPassword))) {
      return NextResponse.json({ success: false, message: 'Master password incorrect.' }, { status: 403 });
    }
    if (!id || !ObjectId.isValid(String(id))) {
      return NextResponse.json({ success: false, message: 'Invalid ID.' }, { status: 400 });
    }
    if (!Array.isArray(permissions)) {
      return NextResponse.json({ success: false, message: 'Permissions must be an array.' }, { status: 400 });
    }

    const db = await getDatabase();
    const result = await db.collection('admin_credentials').updateOne(
      { _id: new ObjectId(String(id)) },
      { $set: { permissions, updatedAt: new Date() } },
    );
    if (result.matchedCount === 0) {
      return NextResponse.json({ success: false, message: 'Credential not found.' }, { status: 404 });
    }
    return NextResponse.json({ success: true, message: 'Permissions updated successfully.' });
  } catch (e) {
    console.error('[PATCH /api/admin/credentials]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}

// ── DELETE — remove a credential (master admin + master password confirmation)
export async function DELETE(req: NextRequest) {
  const auth = await requireAdmin(req, { masterOnly: true });
  if ('error' in auth) return auth.error;

  try {
    const { id, masterPassword } = await req.json();
    if (typeof masterPassword !== 'string' || !(await verifyMasterPassword(masterPassword))) {
      return NextResponse.json({ success: false, message: 'Master password incorrect.' }, { status: 403 });
    }
    if (!id || !ObjectId.isValid(String(id))) {
      return NextResponse.json({ success: false, message: 'Invalid ID.' }, { status: 400 });
    }
    const db = await getDatabase();
    await db.collection('admin_credentials').deleteOne({ _id: new ObjectId(String(id)) });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error('[DELETE /api/admin/credentials]', e);
    return NextResponse.json({ success: false, message: 'Server error.' }, { status: 500 });
  }
}
