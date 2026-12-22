import { RepeatRule, Subscription, Transaction } from './types';

/**
 * 구독 레지스트리: 거래의 원문 가맹점명(description)과 화면에 보이는 이름(displayName)을 분리한다.
 * - description은 매칭 키이므로 구독을 수정해도 절대 바꾸지 않는다.
 * - 같은 원문이 다시 들어오면 aliases로 기존 구독을 찾아 연결한다.
 */

export function normalizeMerchant(description: string): string {
  return description.replace(/[·,.\s]+/g, ' ').trim().toLowerCase();
}

function defaultDisplayName(description: string): string {
  return description.split(',')[0].trim() || description;
}

/** 규칙의 빈 값을 거래 날짜로 채운다 */
export function completeRule(rule: RepeatRule | undefined, date: string): RepeatRule {
  const [, month, day] = date.split('-').map(Number);
  const period = rule?.period ?? 'monthly';
  if (period === 'monthly') return { period, dayOfMonth: rule?.dayOfMonth ?? day };
  if (period === 'yearly') {
    return { period, dayOfMonth: rule?.dayOfMonth ?? day, month: rule?.month ?? month };
  }
  return { ...rule, period };
}

export interface Ledger {
  transactions: Transaction[];
  subscriptions: Subscription[];
}

/**
 * 모든 구독 거래를 레지스트리에 연결한다. 여러 번 실행해도 결과가 같다.
 * ID가 없거나 거래마다 ID가 달랐던 기존 데이터도 여기서 정리된다.
 */
export function reconcileSubscriptions(transactions: Transaction[], subscriptions: Subscription[]): Ledger {
  const subs = new Map(subscriptions.map((s) => [s.id, { ...s, aliases: [...s.aliases] }]));
  const byAlias = new Map<string, Subscription>();
  for (const s of subs.values()) for (const a of s.aliases) byAlias.set(a, s);

  // 오래된 거래부터 처리해 결과가 입력 순서에 좌우되지 않게 한다
  const linked = new Map<string, Subscription>();
  const ordered = transactions
    .filter((t) => t.type === 'subscription')
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const tx of ordered) {
    const key = normalizeMerchant(tx.description);
    let sub = (tx.subscriptionId ? subs.get(tx.subscriptionId) : undefined) ?? byAlias.get(key);
    if (!sub) {
      sub = {
        id: tx.subscriptionId ?? crypto.randomUUID(),
        displayName: defaultDisplayName(tx.description),
        aliases: [],
        repeatRule: completeRule(tx.repeatRule, tx.date),
      };
      subs.set(sub.id, sub);
    }
    if (!byAlias.has(key)) {
      sub.aliases.push(key);
      byAlias.set(key, sub);
    }
    linked.set(tx.id, sub);
  }

  return {
    transactions: transactions.map((tx) => {
      const sub = linked.get(tx.id);
      return sub ? { ...tx, subscriptionId: sub.id, repeatRule: sub.repeatRule } : tx;
    }),
    subscriptions: [...subs.values()],
  };
}

/** source 구독을 target에 합친다. 이후 source의 원문도 target으로 연결된다. */
export function mergeSubscriptions(ledger: Ledger, sourceId: string, targetId: string): Ledger {
  const source = ledger.subscriptions.find((s) => s.id === sourceId);
  if (!source || sourceId === targetId || !ledger.subscriptions.some((s) => s.id === targetId)) return ledger;
  return reconcileSubscriptions(
    ledger.transactions.map((t) => (t.subscriptionId === sourceId ? { ...t, subscriptionId: targetId } : t)),
    ledger.subscriptions
      .filter((s) => s.id !== sourceId)
      .map((s) => (s.id === targetId ? { ...s, aliases: [...new Set([...s.aliases, ...source.aliases])] } : s)),
  );
}
