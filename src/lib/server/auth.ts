import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

export const SESSION_COOKIE = 'spend-session';
const MIN_LENGTH = 12;

function digest(password: string): Buffer {
  return createHmac('sha256', password).update('spend-viz-session-v1').digest();
}

function appPassword(): string | null {
  const password = process.env.APP_PASSWORD;
  return password && password.length >= MIN_LENGTH ? password : null;
}

/** 비밀번호가 맞으면 쿠키에 넣을 세션 값을 반환 */
export function createSession(password: string): string | null {
  const expected = appPassword();
  if (!expected || !timingSafeEqual(digest(password), digest(expected))) return null;
  return digest(expected).toString('hex');
}

/** 접근을 막아야 하면 응답을, 통과면 null을 반환 */
export function denyAccess(request: NextRequest): NextResponse | null {
  const expected = appPassword();
  if (!expected) {
    // 설정을 빠뜨린 채 배포해도 API가 공개되지 않도록 막는다 (로컬 개발은 허용)
    if (process.env.NODE_ENV !== 'production' && !process.env.APP_PASSWORD) return null;
    return NextResponse.json(
      { error: `서버에 APP_PASSWORD(${MIN_LENGTH}자 이상)를 설정해야 AI 기능을 쓸 수 있습니다.` },
      { status: 503 },
    );
  }
  const actual = Buffer.from(request.cookies.get(SESSION_COOKIE)?.value ?? '', 'hex');
  const wanted = digest(expected);
  if (actual.length === wanted.length && timingSafeEqual(actual, wanted)) return null;
  return NextResponse.json({ error: 'AI 기능이 잠겨 있습니다. 비밀번호를 입력해 주세요.' }, { status: 401 });
}
