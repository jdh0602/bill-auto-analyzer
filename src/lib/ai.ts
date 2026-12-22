import { CLASSIFY_BATCH_SIZE, Classification } from './categories';
import { getClassificationMemory, setClassificationMemory } from './db';
import { normalizeMerchant } from './subscriptionRegistry';

export interface ClassifyItem {
  description: string;
  amount: number;
}

const CONCURRENCY = 3;

async function classifyBatch(items: ClassifyItem[]): Promise<(Classification | null)[]> {
  const response = await fetch('/api/classify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: items.map(({ description, amount }) => ({ description, amount })) }),
    signal: AbortSignal.timeout(60_000),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'AI 분류에 실패했습니다.');
  return data.results;
}

/**
 * 여러 거래를 분류한다. 결과는 입력과 같은 순서이며, 실패한 항목은 null이다.
 * 같은 가맹점은 한 번만 묻고, 성공한 결과만 기억한다.
 */
export async function classifyTransactions(
  items: ClassifyItem[],
  onProgress?: (done: number, total: number) => void,
): Promise<(Classification | null)[]> {
  const known = new Map<string, Classification>();
  const pending = new Map<string, ClassifyItem>();
  for (const item of items) {
    const key = normalizeMerchant(item.description);
    if (!key || known.has(key) || pending.has(key)) continue;
    const memory = await getClassificationMemory(item.description);
    if (memory) known.set(key, memory as Classification);
    else pending.set(key, item);
  }

  const queue = [...pending.values()];
  const batches: ClassifyItem[][] = [];
  for (let i = 0; i < queue.length; i += CLASSIFY_BATCH_SIZE) batches.push(queue.slice(i, i + CLASSIFY_BATCH_SIZE));

  const report = () => onProgress?.(items.length - items.filter((x) => pending.has(normalizeMerchant(x.description))).length, items.length);
  report();

  const worker = async () => {
    for (let batch = batches.shift(); batch; batch = batches.shift()) {
      try {
        const results = await classifyBatch(batch);
        for (const [i, item] of batch.entries()) {
          const result = results[i];
          if (!result) continue;
          known.set(normalizeMerchant(item.description), result);
          await setClassificationMemory(item.description, result.category, result.type);
        }
      } catch (error) {
        console.error('분류 실패:', error);
      }
      // 실패해도 진행률은 올라간다
      for (const item of batch) pending.delete(normalizeMerchant(item.description));
      report();
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));

  return items.map((item) => known.get(normalizeMerchant(item.description)) ?? null);
}
