import { NextRequest, NextResponse } from 'next/server';
import { createSession, denyAccess, SESSION_COOKIE } from '@/lib/server/auth';

/** AI 기능을 쓸 수 있는 상태인지 확인 */
export async function GET(request: NextRequest) {
  return denyAccess(request) ?? NextResponse.json({ ok: true });
}

export async function POST(request: NextRequest) {
  const { password } = await request.json().catch(() => ({}));
  const session = typeof password === 'string' ? createSession(password) : null;
  if (!session) return NextResponse.json({ error: '비밀번호가 맞지 않습니다.' }, { status: 401 });

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, session, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api',
    maxAge: 60 * 60 * 24 * 90,
  });
  return response;
}
