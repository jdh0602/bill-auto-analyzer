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
  date: string,
  timeout: number = 30000  // ← 기본 30초 타임아웃
): Promise<string> {
  ...
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);
  
  const response = await fetch(CLASSIFY_API_URL, {
    ...
    signal: controller.signal,  // ← 타임아웃 신호 연결
  });
  
  clearTimeout(timeoutId);  // ← 정상 응답 받으면 타이머 해제
  
  ...
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      console.warn('Classification timed out');  // ← 타임아웃 로그
    } else {
      console.error('Classification failed:', error);
    }
    return '기타';
  }
}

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

/** 여러 거래를 한 번에 분류 (동적 배치, 항상 concurrencyLimit개 동시 처리)
 * @param onProgress 진행률 콜백 (완료된 개수 / 전체 개수)
 */
export async function classifyTransactions(
  transactions: Pick<Transaction, 'description' | 'amount' | 'date'>[],
  onProgress?: (done: number, total: number) => void
): Promise<Record<string, string>> {
  const results: Record<string, string> = {};
  const concurrencyLimit = 10;

  const validTs = transactions.filter(tx => tx.description);
  const total = validTs.length;
  const ids = validTs.map(tx => `${tx.date}-${tx.description}-${tx.amount}`);
  let done = 0;

  let index = 0;
  let runningCount = 0;
  let release: (() => void) | undefined;
  let waitPromise: Promise<void>;

  function waitForSlot(): Promise<void> {
    if (runningCount < concurrencyLimit) return Promise.resolve();
    waitPromise = new Promise<void>(r => { release = r; });
    return waitPromise;
  }

  while (index < validTs.length || runningCount > 0) {
    // 처리 가능한 슬롯이 있으면 거래 추가
    while (index < validTs.length && runningCount < concurrencyLimit) {
      const tx = validTs[index];
      const id = ids[index];
      runningCount++;
      classifyTransaction(tx.description, tx.amount, tx.date)
        .then(category => {
          results[id] = category;
        })
        .catch(() => {
          results[id] = '기타';
        })
        .finally(() => {
          done++;
          if (onProgress) onProgress(done, total);
          runningCount--;
          if (release) {
            release();
            release = undefined;
          }
        });
      index++;
    }

    // 슬롯 풀릴 때까지 대기
    if (runningCount >= concurrencyLimit) {
      await waitForSlot();
    }
  }

  return results;
}