import { Transaction } from './types';
import { getClassificationMemory, setClassificationMemory } from './db';

const CLASSIFY_API_URL = '/api/classify';

const CATEGORIES = [
  '식비',       // 식당 포함 (통합)
  '배달',
  '패스트푸드',
  '카페',
  '편의점',
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

// AI가 '식당'으로 분류하면 '식비'로 통합
const MERGED_CATEGORIES: Record<string, string> = {
  '식당': '식비',
};

export async function classifyTransaction(
  description: string,
  amount: number,
  date: string
): Promise<{ category: string; type: 'one-time' | 'installment' | 'subscription' }> {
  if (!description) return { category: '기타', type: 'one-time' };

  // 1. 메모리 확인
  const cached = await getClassificationMemory(description);
  if (cached) {
    return { category: cached.category, type: cached.type as 'one-time' | 'installment' | 'subscription' };
  }

  // 2. AI 분류 (매핑에 없는 항목만)
  try {
    const response = await fetch(CLASSIFY_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        description,
        amount,
        date,
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const data = await response.json();
    let category = data.category || '';
    let type: 'one-time' | 'installment' | 'subscription' = data.type || 'one-time';

    // 통합 카테고리 적용
    if (MERGED_CATEGORIES[category]) {
      category = MERGED_CATEGORIES[category];
    }

    if (!CATEGORIES.includes(category)) {
      console.warn(`API returned unknown category: "${category}", defaulting to 기타`);
      category = '기타';
    }

    // 3. 메모리 저장
    await setClassificationMemory(description, category, type);

    return { category, type };
  } catch (error) {
    console.error('Classification failed:', error);
    return { category: '기타', type: 'one-time' };
  }
}

/** 여러 거래를 한 번에 분류 (전체 동시 처리) */
export async function classifyTransactions(
  transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[],
  onProgress?: (done: number, total: number) => void
): Promise<Map<string, { category: string; type: 'one-time' | 'installment' | 'subscription' }>> {
  const results = new Map<string, { category: string; type: 'one-time' | 'installment' | 'subscription' }>();

  const validTs = transactions.filter(tx => tx.description);
  const total = validTs.length;
  const ids = validTs.map(tx => `${tx.date}-${tx.description}-${tx.amount}`);
  let done = 0;

  // 모든 요청 한 번에 spawn
  const promises = validTs.map(async (tx, index) => {
    const id = ids[index];
    try {
      const result = await classifyTransaction(tx.description, tx.amount, tx.date);
      results.set(id, result);
    } catch {
      results.set(id, { category: '기타', type: 'one-time' });
    }
    // 요청 완료마다 진행률 업데이트
    done++;
    if (onProgress) onProgress(done, total);
  });

  // 모두 완료될 때까지 대기
  await Promise.all(promises);

  return results;
}
