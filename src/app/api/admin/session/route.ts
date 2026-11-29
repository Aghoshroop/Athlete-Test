import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_EMAIL,
  isSystemAdminEmail,
  normalizeEmail,
} from '@/lib/admin/admin-config';
import {
  ADMIN_SESSION_COOKIE,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from '@/lib/admin/cloud-registry';

export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  const verified = verifyAdminSessionToken(token);
  if (!verified.valid || !isSystemAdminEmail(verified.email)) {
    return NextResponse.json({ authorized: false }, { status: 403 });
  }
  return NextResponse.json({
    authorized: true,
    email: verified.email,
    role: 'ADMIN',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string };
    const cleanEmail = normalizeEmail(body?.email);

    if (!isSystemAdminEmail(cleanEmail)) {
      const denied = NextResponse.json(
        { authorized: false, message: 'Forbidden: Only the system owner can hold admin privileges.' },
        { status: 403 }
      );
      denied.cookies.delete(ADMIN_SESSION_COOKIE);
      return denied;
    }

    const token = createAdminSessionToken(ADMIN_EMAIL);
    const res = NextResponse.json({
      authorized: true,
      email: ADMIN_EMAIL,
      role: 'ADMIN',
    });

    const isHttps =
      req.headers.get('x-forwarded-proto')?.split(',')[0].trim() === 'https' ||
      req.nextUrl.protocol === 'https:';

    res.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: isHttps,
      path: '/',
      maxAge: 7 * 24 * 60 * 60,
    });

    return res;
  } catch {
    return NextResponse.json({ authorized: false, message: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ authorized: false, loggedOut: true });
  res.cookies.delete(ADMIN_SESSION_COOKIE);
  return res;
}
