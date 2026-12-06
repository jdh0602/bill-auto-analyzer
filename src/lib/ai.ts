import { Transaction } from './types';

const SOLAR_API_KEY = process.env.SOLAR_API_KEY;
const SOLAR_API_URL = 'https://api.upstage.ai/v1/solar-1-mini-chat/completion';

const CATEGORIES = [
  '식비',
  '배달',
  '패스트푸드',
  '식당',
  '카페',
  '구독',
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

const SYSTEM_PROMPT = `당신은 지출 내역을 카테고리로 분류하는 도우미입니다.
다음 거래를 보고 아래 카테고리 중 하나로만 분류하세요.
답변은 카테고리명 한 줄로만 작성하세요. 다른 설명은 하지 마세요.

카테고리: ${CATEGORIES.join(', ')}`;

export async function classifyTransaction(
  description: string,
  amount: number,
  date: string
): Promise<string> {
  if (!SOLAR_API_KEY) {
    console.warn('SOLAR_API_KEY not set, returning "기타"');
    return '기타';
  }

  const userMessage = `거래: "${description}", ${amount.toLocaleString()}원, ${date}\n카테고리:`;

  try {
    const response = await fetch(SOLAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SOLAR_API_KEY}`,
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
        model: 'solar-1-mini-chat',
        max_tokens: 10,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      throw new Error(`Solar API error: ${response.status}`);
    }

    const data = await response.json();
    let category = data.choices?.[0]?.message?.content?.trim() || '';

    // 응답이 카테고리에 없으면 기타로
    if (!CATEGORIES.includes(category)) {
      console.warn(`AI returned unknown category: "${category}", defaulting to 기타`);
      category = '기타';
    }

    return category;
  } catch (error) {
    console.error('Solar API classification failed:', error);
    return '기타';
  }
}

/** 여러 거래를 한 번에 분류 (배치) */
export async function classifyTransactions(transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[]): Promise<Record<string, string>> {
  const results: Record<string, string> = {};

  // 한 번에 하나씩 분류 (배치 API가 아니므로 순차 처리)
  for (const tx of transactions) {
    const id = `${tx.date}-${tx.description}-${tx.amount}`;
    results[id] = await classifyTransaction(tx.description, tx.amount, tx.date);
  }

  return results;
}
