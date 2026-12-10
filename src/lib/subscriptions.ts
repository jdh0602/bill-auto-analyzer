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

/**
 * 다음 결제 예정일 계산
 * - dayOfMonth: 결제일 (1~31)
 * - today: 오늘 날짜 (Date)
 * - 이번 달 결제일이 지났으면 다음 달로
 * - 31일인데 그 달이 30일까지면 말일로 처리
 */
export function computeNextPaymentDate(
  dayOfMonth: number | undefined,
  today: Date,
): { date: string; daysRemaining: number } | null {
  if (dayOfMonth == null) return null;

  const now = new Date(today);
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth(); // 0~11
  const todayDate = now.getDate();

  // 이번 달 결제일 계산 (말일 처리)
  const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const paymentDay = Math.min(dayOfMonth, daysInCurrentMonth);

  // 이번 달 결제일이 오늘 이전이면 다음 달로
  const thisMonthPaymentDate = new Date(currentYear, currentMonth, paymentDay);
  if (thisMonthPaymentDate <= now) {
    // 다음 달
    const nextMonth = currentMonth + 1;
    const nextYear = nextMonth > 11 ? currentYear + 1 : currentYear;
    const nextMonthIndex = nextMonth > 11 ? 0 : nextMonth;
    const daysInNextMonth = new Date(nextYear, nextMonthIndex + 1, 0).getDate();
    const nextPaymentDay = Math.min(dayOfMonth, daysInNextMonth);
    const nextPaymentDate = new Date(nextYear, nextMonthIndex, nextPaymentDay);
    const daysRemaining = Math.ceil((nextPaymentDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return {
      date: nextPaymentDate.toISOString().slice(0, 10),
      daysRemaining: Math.max(0, daysRemaining),
    };
  }

  // 아직 이번 달 결제일이 남음
  const daysRemaining = Math.ceil((thisMonthPaymentDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  return {
    date: thisMonthPaymentDate.toISOString().slice(0, 10),
    daysRemaining: Math.max(0, daysRemaining),
  };
}

/**
 * 구독 그룹별 다음 결제 예정 정보 추가
 */
export function enrichWithNextPayment(
  groups: SubscriptionGroup[],
  today: Date,
): (SubscriptionGroup & { nextPayment: { date: string; daysRemaining: number } | null })[] {
  return groups.map((g) => ({
    ...g,
    nextPayment: computeNextPaymentDate(g.dayOfMonth, today),
  }));
}

/**
 * 다가오는 결제 목록 (남은 일수 기준 오름차순)
 */
export interface UpcomingPayment {
  name: string;
  amount: number;
  nextDate: string;
  daysRemaining: number;
}

export function getUpcomingPayments(
  groups: SubscriptionGroup[],
  today: Date,
): UpcomingPayment[] {
  const enriched = enrichWithNextPayment(groups, today);
  const upcoming = enriched
    .filter((g) => g.nextPayment != null && g.nextPayment.daysRemaining >= 0)
    .map((g) => ({
      name: g.name,
      amount: g.monthlyAmount,
      nextDate: g.nextPayment!.date,
      daysRemaining: g.nextPayment!.daysRemaining,
    }));
  return upcoming.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * 이번 달 남은 구독 결제일 목록 (날짜 → [{name, amount}])
 * CumulativeChart에서 점 표시용
 */
export function getThisMonthSubscriptionPaymentDates(
  groups: SubscriptionGroup[],
  month: string,
  today: Date,
): Map<string, { name: string; amount: number }> {
  const result = new Map<string, { name: string; amount: number }>();
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const todayDate = today.getDate();

  for (const g of groups) {
    if (g.dayOfMonth == null) continue;
    const paymentDay = Math.min(g.dayOfMonth, daysInMonth);
    if (paymentDay <= todayDate) continue; // 이미 지났으면 제외
    const date = `${month}-${String(paymentDay).padStart(2, '0')}`;
    const existing = result.get(date);
    if (existing) {
      // 같은 날 여러 구독 결제면 금액 합산
      existing.amount += g.monthlyAmount;
      existing.name += `, ${g.name}`;
    } else {
      result.set(date, { name: g.name, amount: g.monthlyAmount });
    }
  }
  return result;
}

