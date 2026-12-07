import { Transaction } from './types';

const CLASSIFY_API_URL = '/api/classify';

const CATEGORIES = [
  '식비',       // 식당 포함 (통합)
  '배달',
  '패스트푸드',
  '카페',
  '편의점',    // 새로 추가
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

// AI가 '식당'으로 분류하면 '식비'로 통합
const MERGED_CATEGORIES: Record<string, string> = {
  '식당': '식비',
};

export async function classifyTransaction(
  description: string,
  amount: number,
  date: string
): Promise<string> {
  if (!description) return '기타';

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

    // 통합 카테고리 적용
    if (MERGED_CATEGORIES[category]) {
      category = MERGED_CATEGORIES[category];
    }

    if (!CATEGORIES.includes(category)) {
      console.warn(`API returned unknown category: "${category}", defaulting to 기타`);
      category = '기타';
    }

    return category;
  } catch (error) {
    console.error('Classification failed:', error);
    return '기타';
  }
}

/** 여러 거래를 한 번에 분류 (전체 동시 처리) */
export async function classifyTransactions(
  transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[],
  onProgress?: (done: number, total: number) => void
): Promise<Record<string, string>> {
  const results: Record<string, string> = {};

  const validTs = transactions.filter(tx => tx.description);
  const total = validTs.length;
  const ids = validTs.map(tx => `${tx.date}-${tx.description}-${tx.amount}`);
  let done = 0;

  // 모든 요청 한 번에 spawn
  const promises = validTs.map(async (tx, index) => {
    const id = ids[index];
    try {
      const category = await classifyTransaction(tx.description, tx.amount, tx.date);
      results[id] = category;
    } catch {
      results[id] = '기타';
    }
    // 요청 완료마다 진행률 업데이트
    done++;
    if (onProgress) onProgress(done, total);
  });

  // 모두 완료될 때까지 대기
  await Promise.all(promises);

  return results;
}