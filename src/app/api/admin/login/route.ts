import { NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  getAdminCookieConfig,
  verifyAdminPassword,
} from '@/lib/admin-auth';

export async function POST(req: Request) {
  try {
    const { password } = await req.json();
    if (!verifyAdminPassword(String(password || ''))) {
      return NextResponse.json({ error: 'Contraseña incorrecta.' }, { status: 401 });
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(getAdminCookieConfig());
    return res;
  } catch {
    return NextResponse.json({ error: 'Error al iniciar sesión.' }, { status: 500 });
  }
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}

