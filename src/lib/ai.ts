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

/** 여러 거래를 한 번에 분류 (배치 - 순차 호출) */
export async function classifyTransactions(transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[]): Promise<Record<string, string>> {
  const results: Record<string, string> = {};

  for (const tx of transactions) {
    if (!tx.description) continue;
    const id = `${tx.date}-${tx.description}-${tx.amount}`;
    results[id] = await classifyTransaction(tx.description, tx.amount, tx.date);
  }

  return results;
}
