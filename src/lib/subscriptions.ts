import { Transaction } from './types';

export interface SubscriptionGroup {
  subscriptionId: string;       // subscriptionId 또는 식별자
  name: string;                 // 서비스명 (description 기반)
  monthlyAmount: number;        // 최근 월 금액
  dayOfMonth: number | undefined; // 결제일
  firstPaymentMonth: string;    // 첫 결제월 (YYYY-MM)
  totalSpent: number;           // 누적 합계
  transactionCount: number;     // 거래 횟수
  lastTransactionDate: string;  // 최근 거래일
  transactions: Transaction[];  // 원본 거래 목록
}

/**
 * 전체 거래 중 구독만 골라 subscriptionId(없으면 설명) 기준으로 묶는다.
 */
export function groupSubscriptions(transactions: Transaction[]): SubscriptionGroup[] {
  // 1. 구독만 필터링
  const subs = transactions.filter((t) => t.type === 'subscription');
  if (subs.length === 0) return [];

  // 2. subscriptionId별 그룹
  const groups = new Map<string, Transaction[]>();
  for (const tx of subs) {
    const key = tx.subscriptionId || tx.description;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tx);
  }

  // 3. 각 그룹을 SubscriptionGroup으로 변환
  const result: SubscriptionGroup[] = [];
  for (const [id, txs] of groups) {
    // 날짜순 정렬
    txs.sort((a, b) => a.date.localeCompare(b.date));

    const first = txs[0];
    const last = txs[txs.length - 1];

    // 최근 월 금액 = 가장 최근 거래의 금액 (반복 결제라면 동일해야 함)
    const monthlyAmount = last.amount;

    // 첫 결제월
    const firstPaymentMonth = first.date.slice(0, 7);

    // 누적 합계
    const totalSpent = txs.reduce((s, t) => s + t.amount, 0);

    // 결제일 (반복 규칙에서)
    const dayOfMonth = first.repeatRule?.dayOfMonth;

    // 서비스명: subscriptionId가 있으면 그걸로, 없으면 설명 첫 줄
    const name = first.subscriptionId || first.description.split(',')[0].trim() || first.description;

    result.push({
      subscriptionId: id,
      name,
      monthlyAmount,
      dayOfMonth,
      firstPaymentMonth,
      totalSpent,
      transactionCount: txs.length,
      lastTransactionDate: last.date,
      transactions: txs,
    });
  }

  // 누적 지출 합계 기준 내림차순 정렬
  result.sort((a, b) => b.totalSpent - a.totalSpent);

  return result;
}

/**
 * 구독 목록 요약
 */
export interface SubscriptionSummary {
  monthlyTotal: number;         // 월 구독 합계
  annualTotal: number;          // 연간 환산 (월 합계 × 12)
  count: number;                // 구독 서비스 수
  groups: SubscriptionGroup[];  // 상세 목록
}

export function computeSubscriptionSummary(transactions: Transaction[]): SubscriptionSummary {
  const groups = groupSubscriptions(transactions);
  const monthlyTotal = groups.reduce((s, g) => s + g.monthlyAmount, 0);
  const annualTotal = monthlyTotal * 12;

  return {
    monthlyTotal,
    annualTotal,
    count: groups.length,
    groups,
  };
}
