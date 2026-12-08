import { cookies } from 'next/headers';
import crypto from 'crypto';

const COOKIE_NAME = 'arabian_admin_session';

function getExpectedToken(): string {
  const password = process.env.ADMIN_PASSWORD || '';
  return crypto.createHash('sha256').update(`admin-salt:${password}`).digest('hex');
}

export function verifyAdminPassword(password: string): boolean {
  const expected = process.env.ADMIN_PASSWORD || '';
  if (!expected) return false;
  return password === expected;
}

export function isAdminAuthenticated(): boolean {
  const cookieStore = cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token || !process.env.ADMIN_PASSWORD) return false;
  return token === getExpectedToken();
}

export function getAdminCookieConfig() {
  return {
    name: COOKIE_NAME,
    value: getExpectedToken(),
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 días
  };
}

export const ADMIN_COOKIE_NAME = COOKIE_NAME;

