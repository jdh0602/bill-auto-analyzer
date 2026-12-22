import { NextRequest, NextResponse } from 'next/server';
import { CATEGORIES, CLASSIFY_BATCH_SIZE, Classification } from '@/lib/categories';
import { askAI, parseJsonArray } from '@/lib/server/ai';
import { denyAccess } from '@/lib/server/auth';

export const maxDuration = 60;

const TYPES = ['one-time', 'installment', 'subscription'];
const MERGED_CATEGORIES: Record<string, string> = { '식당': '식비' };

/** 거래 여러 건을 한 번에 분류한다. 분류하지 못한 항목은 null. */
export async function POST(request: NextRequest) {
  const denied = denyAccess(request);
  if (denied) return denied;

  const { items } = await request.json().catch(() => ({}));
  if (!Array.isArray(items) || items.length === 0 || items.length > CLASSIFY_BATCH_SIZE) {
    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  }

  const list = items.map((item, i) => ({
    i,
    description: String(item?.description ?? '').slice(0, 200),
    amount: Number(item?.amount) || 0,
  }));
  const prompt = `다음 거래들의 카테고리와 유형을 분류하세요.

카테고리: ${CATEGORIES.join(', ')}
유형:
- subscription: 정기결제, 구독, 프리미엄, 멤버십
- installment: 할부
- one-time: 그 외

거래 목록(JSON):
${JSON.stringify(list)}

각 거래의 i를 그대로 써서 JSON 배열만 답하세요.
형식: [{"i": 0, "category": "카테고리명", "type": "one-time"}]`;

  try {
    const results: (Classification | null)[] = items.map(() => null);
    for (const row of parseJsonArray(await askAI(prompt, 50_000)) as { i?: number; category?: string; type?: string }[]) {
      const category = MERGED_CATEGORIES[row?.category ?? ''] ?? row?.category;
      if (typeof row?.i !== 'number' || !(row.i in results)) continue;
      if (!category || !CATEGORIES.includes(category) || !row.type || !TYPES.includes(row.type)) continue;
      results[row.i] = { category, type: row.type as Classification['type'] };
    }
    return NextResponse.json({ results });
  } catch (error) {
    // 거래 내용은 로그에 남기지 않는다
    console.error('[classify]', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json({ error: 'AI 분류에 실패했습니다.' }, { status: 502 });
  }
}
