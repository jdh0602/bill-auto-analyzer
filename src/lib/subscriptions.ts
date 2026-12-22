import { Subscription, Transaction } from './types';
import { toDateStr } from './format';

/**
 * 윤년 여부
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

/**
 * 월의 일수 (윤년 반영)
 */
export function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return new Date(year, month, 0).getDate();
}

/**
 * repeatRule 기반 다음 결제일 계산
 * - fromDate: 기준 날짜 (Date)
 * - 반환: 다음 결제일 Date (fromDate보다 미래)
 */
export function nextPaymentDate(
  rule: { period?: string; dayOfMonth?: number; month?: number; dayOfWeek?: number } | undefined,
  fromDate: Date,
): Date | null {
  if (!rule || !rule.period) return null;

  const now = new Date(fromDate);
  const period = rule.period;
  const dayOfMonth = rule.dayOfMonth;
  const month = rule.month; // yearly 전용

  if (period === 'monthly' && dayOfMonth != null) {
    // 이번 달 결제일
    const daysInThisMonth = daysInMonth(now.getFullYear(), now.getMonth() + 1);
    const paymentDay = Math.min(dayOfMonth, daysInThisMonth);
    const thisMonthDate = new Date(now.getFullYear(), now.getMonth(), paymentDay);
    if (thisMonthDate > now) return thisMonthDate;

    // 다음 달
    const nextMonth = now.getMonth() + 1;
    const nextYear = nextMonth > 11 ? now.getFullYear() + 1 : now.getFullYear();
    const nextMonthIndex = nextMonth > 11 ? 0 : nextMonth;
    const daysInNextMonth = daysInMonth(nextYear, nextMonthIndex + 1);
    const nextPaymentDay = Math.min(dayOfMonth, daysInNextMonth);
    return new Date(nextYear, nextMonthIndex, nextPaymentDay);
  }

  if (period === 'yearly' && month != null) {
    // 이번 해 결제월
    const currentYear = now.getFullYear();
    const daysInThisMonth = daysInMonth(currentYear, month);
    const paymentDay = dayOfMonth != null ? Math.min(dayOfMonth, daysInThisMonth) : daysInThisMonth;
    const thisYearDate = new Date(currentYear, month - 1, paymentDay);
    if (thisYearDate > now) return thisYearDate;

    // 다음 해
    const nextYear = currentYear + 1;
    const daysInNextMonth = daysInMonth(nextYear, month);
    const nextPaymentDay = dayOfMonth != null ? Math.min(dayOfMonth, daysInNextMonth) : daysInNextMonth;
    return new Date(nextYear, month - 1, nextPaymentDay);
  }

  if (period === 'weekly' && rule.dayOfWeek != null) {
    const currentDow = now.getDay();
    const targetDow = rule.dayOfWeek;
    const diff = (targetDow - currentDow + 7) % 7;
    const daysToAdd = diff === 0 ? 7 : diff;
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysToAdd);
  }

  return null;
}

/**
 * repeatRule 기반 결제일 간격 (개월)
 * - monthly: 1
 * - yearly: 12
 * - weekly: 0.2308 (7/30.44)
 * - daily: 0.0329 (1/30.44)
 * - undefined/null: 1 (기본)
 */
export function periodToMonths(period: string | undefined): number {
  switch (period) {
    case 'monthly': return 1;
    case 'yearly': return 12;
    case 'weekly': return 7 / 30.44;
    case 'daily': return 1 / 30.44;
    default: return 1;
  }
}

/**
 * repeatRule 기반 월간 환산 금액
 * - monthly: 금액 그대로
 * - yearly: 금액 / 12
 * - weekly: 금액 * 4.345 (월 평균 주 수)
 * - daily: 금액 * 30.44
 */
export function toMonthlyEquivalent(amount: number, period: string | undefined): number {
  switch (period) {
    case 'monthly': return amount;
    case 'yearly': return amount / 12;
    case 'weekly': return amount * 4.345;
    case 'daily': return amount * 30.44;
    default: return amount;
  }
}

/**
 * 결제일이 30일 이내인지 확인
 */
export function isWithinDays(date: Date, days: number, from: Date = new Date()): boolean {
  const diff = date.getTime() - from.getTime();
  const dayDiff = diff / (1000 * 60 * 60 * 24);
  return dayDiff >= 0 && dayDiff <= days;
}

/**
 * 결제일까지 남은 일수
 */
export function daysUntil(date: Date, from: Date = new Date()): number {
  const diff = date.getTime() - from.getTime();
  return Math.max(0, Math.round(diff / (1000 * 60 * 60 * 24)));
}

/**
 * 이번 달 남은 구독 결제일 + 금액 (월별 반영용)
 * - 실제 결제 달에만 금액 반영
 */
export interface ThisMonthSubscriptionPayment {
  date: string; // YYYY-MM-DD
  name: string;
  amount: number; // 실제 금액 (연간 구독은 금액 그대로)
  monthlyEquivalent: number; // 월간 환산 금액
  isAnnual: boolean;
}

export interface SubscriptionGroup {
  subscriptionId: string;       // subscriptionId 또는 식별자
  name: string;                 // 서비스명 (description 기반)
  amount: number;               // 최근 거래 금액 (실제 납부액)
  period: string | undefined;   // repeatRule.period (monthly|yearly|weekly|daily|undefined)
  periodMonths: number;         // periodToMonths 결과
  monthlyEquivalent: number;    // 월간 환산 금액 (연간 구독은 /12)
  dayOfMonth: number | undefined; // 결제일 (monthly/yearly)
  dayOfWeek: number | undefined;  // 결제 요일 (weekly)
  month: number | undefined;      // 결제 월 (yearly)
  firstPaymentMonth: string;    // 첫 결제월 (YYYY-MM)
  totalSpent: number;           // 누적 합계
  transactionCount: number;     // 거래 횟수
  lastTransactionDate: string;  // 최근 거래일
  transactions: Transaction[];  // 원본 거래 목록
}

/**
 * 전체 거래 중 구독만 골라 subscriptionId(없으면 설명) 기준으로 묶는다.
 */
export function groupSubscriptions(transactions: Transaction[], subscriptions: Subscription[] = []): SubscriptionGroup[] {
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

  const names = new Map(subscriptions.map((s) => [s.id, s.displayName]));

  // 3. 각 그룹을 SubscriptionGroup으로 변환
  const result: SubscriptionGroup[] = [];
  for (const [id, txs] of groups) {
    // 날짜순 정렬
    txs.sort((a, b) => a.date.localeCompare(b.date));

    const first = txs[0];
    const last = txs[txs.length - 1];

    // 실제 납부 금액
    const amount = last.amount;

    // repeatRule 정보
    const rule = first.repeatRule;
    const period = rule?.period;
    const periodMonths = periodToMonths(period);
    const monthlyEquivalent = toMonthlyEquivalent(amount, period);
    const dayOfMonth = rule?.dayOfMonth;
    const dayOfWeek = rule?.dayOfWeek;
    const month = rule?.month; // yearly 전용

    // 첫 결제월
    const firstPaymentMonth = first.date.slice(0, 7);

    // 누적 합계
    const totalSpent = txs.reduce((s, t) => s + t.amount, 0);

    // 서비스명: 구독에 저장된 표시 이름, 없으면 설명 첫 줄
    const name = names.get(id) || first.description.split(',')[0].trim() || first.description;

    result.push({
      subscriptionId: id,
      name,
      amount,
      period,
      periodMonths,
      monthlyEquivalent,
      dayOfMonth,
      dayOfWeek,
      month,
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

export function computeSubscriptionSummary(transactions: Transaction[], subscriptions: Subscription[] = []): SubscriptionSummary {
  const groups = groupSubscriptions(transactions, subscriptions);
  // 월 합계 = 각 구독의 월간 환산 금액 합계
  const monthlyTotal = groups.reduce((s, g) => s + g.monthlyEquivalent, 0);
  // 연간 환산 = 월 합계 × 12
  const annualTotal = monthlyTotal * 12;

  return {
    monthlyTotal,
    annualTotal,
    count: groups.length,
    groups,
  };
}

/**
 * 구독 그룹별 다음 결제 예정 정보 추가
 */
export function enrichWithNextPayment(
  groups: SubscriptionGroup[],
  today: Date,
): (SubscriptionGroup & { nextPayment: { date: string; daysRemaining: number } | null })[] {
  return groups.map((g) => {
    const repeatRule = {
      period: g.period,
      dayOfMonth: g.dayOfMonth,
      month: g.month,
      dayOfWeek: g.dayOfWeek,
    };
    const nextDate = nextPaymentDate(repeatRule, today);
    if (!nextDate) return { ...g, nextPayment: null };
    const daysRemaining = daysUntil(nextDate, today);
    return {
      ...g,
      nextPayment: {
        date: toDateStr(nextDate),
        daysRemaining,
      },
    };
  });
}

/**
 * 다가오는 결제 목록 (남은 일수 기준 오름차순)
 */
export interface UpcomingPayment {
  name: string;
  amount: number;          // 실제 납부 금액
  nextDate: string;
  daysRemaining: number;
  isAnnual: boolean;       // 연간 구독 여부
  isUrgent: boolean;       // 7일 이내 (강조)
  monthlyEquivalent: number; // 월간 환산 금액
}

export function getUpcomingPayments(
  groups: SubscriptionGroup[],
  today: Date,
): UpcomingPayment[] {
  const enriched = enrichWithNextPayment(groups, today);
  const upcoming = enriched
    .filter((g) => {
      if (g.nextPayment == null) return false;
      const daysRemaining = g.nextPayment.daysRemaining;
      // 연간 구독은 30일 전부터 표시, 그 외는 0일 이상
      if (g.period === 'yearly') {
        return daysRemaining >= 0 && daysRemaining <= 30;
      }
      return daysRemaining >= 0;
    })
    .map((g) => ({
      name: g.name,
      amount: g.amount,
      nextDate: g.nextPayment!.date,
      daysRemaining: g.nextPayment!.daysRemaining,
      isAnnual: g.period === 'yearly',
      isUrgent: g.nextPayment!.daysRemaining <= 7 && g.nextPayment!.daysRemaining >= 0,
      monthlyEquivalent: g.monthlyEquivalent,
    }));
  return upcoming.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * 이번 달 남은 구독 결제일 목록 (날짜 → [{name, amount}])
 * CumulativeChart에서 점 표시용
 * - 실제 결제 달에만 금액 반영
 */
export function getThisMonthSubscriptionPaymentDates(
  groups: SubscriptionGroup[],
  month: string,
  today: Date,
): Map<string, { name: string; amount: number; isAnnual: boolean }> {
  const result = new Map<string, { name: string; amount: number; isAnnual: boolean }>();
  const [y, m] = month.split('-').map(Number);
  const daysInM = daysInMonth(y, m);
  const todayDate = today.getDate();

  for (const g of groups) {
    const rule = {
      period: g.period,
      dayOfMonth: g.dayOfMonth,
      month: g.month,
      dayOfWeek: g.dayOfWeek,
    };
    if (!rule.period) continue;

    let paymentDay: number | null = null;

    if (rule.period === 'monthly' && g.dayOfMonth != null) {
      // 월간 구독: 매월 dayOfMonth에 결제
      paymentDay = Math.min(g.dayOfMonth, daysInM);
    } else if (rule.period === 'yearly' && g.month != null) {
      // 연간 구독: 결제 월에만
      if (g.month === m) {
        paymentDay = g.dayOfMonth != null
          ? Math.min(g.dayOfMonth, daysInM)
          : daysInM;
      }
    }

    if (paymentDay == null || paymentDay <= todayDate) continue;

    const date = `${month}-${String(paymentDay).padStart(2, '0')}`;
    const existing = result.get(date);
    if (existing) {
      existing.amount += g.amount;
      existing.name += `, ${g.name}`;
      existing.isAnnual = existing.isAnnual || g.period === 'yearly';
    } else {
      result.set(date, { name: g.name, amount: g.amount, isAnnual: g.period === 'yearly' });
    }
  }
  return result;
}

