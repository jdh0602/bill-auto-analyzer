import { Transaction } from './types';
import { normalizeMerchant } from './subscriptionRegistry';

const keyOf = (t: Transaction) => `${t.date}|${normalizeMerchant(t.description)}|${t.amount}`;

/**
 * 이미 등록된 거래(날짜·항목·금액이 같은 건)를 뺀다.
 * 개수를 비교하므로 같은 날 같은 금액으로 두 번 결제한 진짜 거래는 유지된다.
 */
export function withoutExisting(incoming: Transaction[], existing: Transaction[]): Transaction[] {
  const counts = new Map<string, number>();
  for (const t of existing) counts.set(keyOf(t), (counts.get(keyOf(t)) ?? 0) + 1);
  return incoming.filter((t) => {
    const left = counts.get(keyOf(t)) ?? 0;
    if (left > 0) counts.set(keyOf(t), left - 1);
    return left === 0;
  });
}
