import { NextRequest, NextResponse } from 'next/server';
import { SubscriptionGroup } from '@/lib/subscriptions';

const SOLAR_API_URL = 'https://api.upstage.ai/v1/chat/completions';
const SOLAR_API_KEY = process.env.SOLAR_API_KEY;

interface SubscriptionReportRequest {
  subscriptions: SubscriptionGroup[];
  thisMonthTotal: number;
  lastMonthTotal: number;
  month: string;
  candidates: { name: string; months: string[] }[];
  priceChanges: { name: string; previousAmount: number; currentAmount: number }[];
  cancellationSuspects: { name: string; lastPaymentDate: string; daysPastExpected: number }[];
  duplicateGroups: { category: string; count: number; subscriptions: string[] }[];
}

/**
 * Solar API를 호출하여 월간 구독 리포트를 생성한다.
 */
async function callSolarAPI(request: SubscriptionReportRequest): Promise<string> {
  const prompt = generatePrompt(request);

  const response = await fetch(SOLAR_API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${SOLAR_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'solar-mini-4-5',
      messages: [
        {
          role: 'user',
          content: prompt,
        },
      ],
      max_tokens: 512,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    throw new Error(`Solar API error: ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  const content = data.choices[0]?.message?.content;
  if (!content) {
    throw new Error('Solar API returned empty response');
  }

  return content;
}

/**
 * Solar API에 보낼 프롬프트 생성
 */
function generatePrompt(request: SubscriptionReportRequest): string {
  const { subscriptions, thisMonthTotal, lastMonthTotal, month, candidates, priceChanges, cancellationSuspects, duplicateGroups } = request;

  let prompt = `다음 월간 구독 데이터를 분석하여 3~4문장의 한국어 요약 리포트를 작성해 주세요.\n\n`;
  prompt += `분석 대상 월: ${month}\n\n`;

  // 기본 정보
  prompt += `■ 기본 정보\n`;
  prompt += `- 이번 달 구독 합계: ${thisMonthTotal.toLocaleString()}원\n`;
  prompt += `- 지난달 구독 합계: ${lastMonthTotal.toLocaleString()}원\n`;
  if (lastMonthTotal > 0) {
    const changeNum = (thisMonthTotal - lastMonthTotal) / lastMonthTotal * 100;
    const changeStr = changeNum.toFixed(1);
    prompt += `- 전월 대비: ${changeNum > 0 ? '+' : ''}${changeStr}% (${changeNum > 0 ? '증가' : '감소'})
`;
  }
  prompt += `- 구독 서비스 수: ${subscriptions.length}개\n\n`;

  // 구독 목록
  prompt += `■ 구독 목록\n`;
  for (const s of subscriptions) {
    const isAnnual = s.period === 'yearly';
    prompt += `- ${s.name}: `;
    if (isAnnual) {
      prompt += `연 ${s.amount.toLocaleString()}원 (월 환산 ${s.monthlyEquivalent.toLocaleString()}원)`;
    } else {
      prompt += `${s.monthlyEquivalent.toLocaleString()}원/대여금및수취채권`;
    }
    if (s.dayOfMonth) {
      prompt += `, 결제일 ${s.dayOfMonth}일`;
    }
    prompt += `\n`;
  }
  prompt += `\n`;

  // 감지 결과
  prompt += `■ 감지된 패턴\n`;

  if (candidates.length > 0) {
    prompt += `【구독 후보】(구독으로 전환 검토)\n`;
    for (const c of candidates) {
      prompt += `- ${c.name}: ${c.months.length}개월 연속 등장\n`;
    }
    prompt += `\n`;
  }

  if (priceChanges.length > 0) {
    prompt += `【가격 변동】\n`;
    for (const p of priceChanges) {
      const diff = p.currentAmount - p.previousAmount;
      const sign = diff > 0 ? '인상' : '인하';
      prompt += `- ${p.name}: ${p.previousAmount.toLocaleString()}원 → ${p.currentAmount.toLocaleString()}원 (${sign} ${Math.abs(diff).toLocaleString()}원)\n`;
    }
    prompt += `\n`;
  }

  if (cancellationSuspects.length > 0) {
    prompt += `【해지 의심】\n`;
    for (const s of cancellationSuspects) {
      prompt += `- ${s.name}: 마지막 결제 ${s.lastPaymentDate} 이후 ${s.daysPastExpected}일 경과\n`;
    }
    prompt += `\n`;
  }

  if (duplicateGroups.length > 0) {
    prompt += `【중복 구독】(동일 카테고리)\n`;
    for (const d of duplicateGroups) {
      prompt += `- ${d.category}: ${d.count}개 서비스\n`;
      for (const name of d.subscriptions) {
        prompt += `  · ${name}\n`;
      }
    }
    prompt += `\n`;
  }

  prompt += `위 데이터를 바탕으로 아래 항목별로 요약해 주세요:\n`;
  prompt += `1. 이번 달 총 구독 지출 현황과 전월 대비 변화\n`;
  prompt += `2. 눈에 띄는 가격 변동이 있다면 언급\n`;
  prompt += `3. 해지 의심 구독이 있으면 확인 권장\n`;
  prompt += `4. 중복 구독이 있으면 통합 또는 정리 제안\n`;
  prompt += `5. 구독 후보 중 전환 가치가 높은 항목 제안\n`;
  prompt += `\n답변은 자연스러운 한국어 문장으로, 불필요한 설명 없이 핵심만 작성해 주세요.`;

  return prompt;
}

export async function POST(request: NextRequest) {
  try {
    const body: SubscriptionReportRequest = await request.json();

    // 필수 필드 검증
    if (!body.subscriptions || !body.month) {
      return NextResponse.json(
        { error: '잘못된 요청: subscriptions과 month가 필요합니다.' },
        { status: 400 }
      );
    }

    // Solar API 호출 (15초 타임아웃)
    const timeoutMs = 15000;
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('요청 시간이 초과되었습니다. (15초)')), timeoutMs)
    );

    const resultPromise = callSolarAPI(body);
    const result = await Promise.race([resultPromise, timeoutPromise]);

    return NextResponse.json({ report: result });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
    console.error('[subscription-report] 오류:', message);

    if (message.includes('시간 초과') || message.includes('timeout')) {
      return NextResponse.json(
        { error: '리포트 생성 시간이 초과되었습니다. 다시 시도해 주세요.', timeout: true },
        { status: 408 }
      );
    }

    if (!SOLAR_API_KEY) {
      return NextResponse.json(
        { error: '서버 설정 오류: Solar API 키가 없습니다.' },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: '리포트 생성 중 오류가 발생했습니다.', detail: message },
      { status: 500 }
    );
  }
}
