import { Transaction } from './types';

const CLASSIFY_API_URL = '/api/classify';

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

/** 여러 거래를 한 번에 분류 (병렬 처리, 동시 요청 제한) */
export async function classifyTransactions(transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[]): Promise<Record<string, string>> {
  const results: Record<string, string> = {};
  const concurrencyLimit = 10; // 동시 요청 수 제한

  // 설명 있는 거래만 필터링
  const validTs = transactions.filter(tx => tx.description);

  // 배치로 처리
  for (let i = 0; i < validTs.length; i += concurrencyLimit) {
    const batch = validTs.slice(i, i + concurrencyLimit);
    const batchResults = await Promise.all(
      batch.map(async (tx) => {
        const id = `${tx.date}-${tx.description}-${tx.amount}`;
        try {
          const category = await classifyTransaction(tx.description, tx.amount, tx.date);
          return { id, category };
        } catch {
          return { id, category: '기타' };
        }
      })
    );
    for (const { id, category } of batchResults) {
      results[id] = category;
    }
  }

  return results;
}
