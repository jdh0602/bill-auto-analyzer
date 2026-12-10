import { Transaction } from './types';
import { SubscriptionGroup } from './subscriptions';
import { groupSubscriptions, nextPaymentDate, daysUntil, SubscriptionSummary, getUpcomingPayments } from './subscriptions';

// ============================================================================
// 구독 후보 감지
// ============================================================================

/**
 * 구독 후보 감지 결과
 */
export interface SubscriptionCandidate {
  name: string;                // 항목명
  transactions: Transaction[]; // 관련 거래들
  avgAmount: number;           // 평균 금액
  amountVariance: number;      // 금액 변동률 (±10% 이내인지 확인용)
  paymentDays: number[];       // 결제일(물건) 목록
  dayVariance: number;         // 결제일 변동 (최댓값 - 최솟값)
  months: string[];            // 등장한 월 목록 (YYYY-MM)
  monthCount: number;          // 등장한 개월 수
}

/**
 * type이 'subscription'이 아닌 거래 중, 같은 항목명이
 * 금액 차이 ±10% 이내, 결제일 차이 ±3일 이내로 2개월 이상 연속 나타나면
 * "구독으로 보이는 항목"으로 반환한다.
 */
export function detectSubscriptionCandidates(transactions: Transaction[]): SubscriptionCandidate[] {
  // 구독 아닌 거래만 필터링
  const nonSubs = transactions.filter((t) => t.type !== 'subscription');
  if (nonSubs.length === 0) return [];

  // 항목명 정규화 (공백/특수문자 제거, 소문자)
  const normalizeName = (desc: string) => desc.replace(/[·,.\s]+/g, ' ').trim().toLowerCase();

  // 항목별 그룹
  const groups = new Map<string, Transaction[]>();
  for (const tx of nonSubs) {
    const key = normalizeName(tx.description);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(tx);
  }

  const result: SubscriptionCandidate[] = [];

  for (const [normalizedName, txs] of groups) {
    // 날짜순 정렬
    txs.sort((a, b) => a.date.localeCompare(b.date));

    if (txs.length < 2) continue;

    // 금액 범위 확인 (±10% 이내)
    const amounts = txs.map((t) => t.amount);
    const avgAmount = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const minAmount = Math.min(...amounts);
    const maxAmount = Math.max(...amounts);

    // 평균 대비 변동률 계산
    const maxDeviation = Math.max(
      Math.abs((maxAmount - avgAmount) / avgAmount),
      Math.abs((minAmount - avgAmount) / avgAmount),
    );

    // ±10% 이내인지 확인 (avgAmount가 0이면 제외)
    if (avgAmount === 0 || maxDeviation > 0.1) continue;

    // 결제일(물건) 추출 및 ±3일 이내 확인
    const days = txs.map((t) => {
      const [_, m, d] = t.date.split('-').map(Number);
      return d;
    });
    const minDay = Math.min(...days);
    const maxDay = Math.max(...days);
    const dayVariance = maxDay - minDay;

    // ±3일 이내인지 확인
    if (dayVariance > 3) continue;

    // 등장한 월 추출
    const months = Array.from(new Set(txs.map((t) => t.date.slice(0, 7))));
    const monthCount = months.length;

    // 2개월 이상 연속 등장인지 확인
    // 단순: 최소 2개월 이상 등장
    if (monthCount < 2) continue;

    // 연속성 확인 (월 정렬 후 갭 확인)
    const sortedMonths = months.sort();
    let consecutiveCount = 1;
    let maxConsecutive = 1;
    for (let i = 1; i < sortedMonths.length; i++) {
      const [prevY, prevM] = sortedMonths[i - 1].split('-').map(Number);
      const [currY, currM] = sortedMonths[i].split('-').map(Number);
      const prevEnd = new Date(prevY, prevM, 0).getTime();
      const currStart = new Date(currY, currM, 1).getTime();
      const gap = (currStart - prevEnd) / (1000 * 60 * 60 * 24);

      if (gap <= 35) { // 약 1개월 이내 갭
        consecutiveCount++;
        maxConsecutive = Math.max(maxConsecutive, consecutiveCount);
      } else {
        consecutiveCount = 1;
      }
    }

    // 2개월 이상 연속 등장
    if (maxConsecutive < 2) continue;

    // 실제 항목명 (원본 설명에서 추출)
    const originalName = txs[0].description.split(',')[0].trim();

    result.push({
      name: originalName,
      transactions: txs,
      avgAmount,
      amountVariance: maxDeviation,
      paymentDays: days,
      dayVariance,
      months,
      monthCount,
    });
  }

  // 등장 개월 수 기준 내림차순 정렬
  result.sort((a, b) => b.monthCount - a.monthCount);

  return result;
}

// ============================================================================
// 가격 변동 감지
// ============================================================================

/**
 * 가격 변동 감지 결과
 */
export interface PriceChange {
  name: string;
  previousAmount: number;
  currentAmount: number;
  changeRate: number;       // 변동률 (양수: 인상, 음수: 인하)
  previousDate: string;     // 이전 결제일
  currentDate: string;      // 현재 결제일
  subscriptionId: string;   // 구독 ID
}

/**
 * 같은 구독의 최근 결제 금액이 직전 결제와 다르면 반환한다.
 */
export function detectPriceChanges(groups: SubscriptionGroup[]): PriceChange[] {
  const result: PriceChange[] = [];

  for (const g of groups) {
    if (g.transactions.length < 2) continue;

    // 날짜순 정렬
    const sorted = [...g.transactions].sort((a, b) => a.date.localeCompare(b.date));
    const last = sorted[sorted.length - 1];
    const previous = sorted[sorted.length - 2];

    if (last.amount !== previous.amount) {
      const changeRate = (last.amount - previous.amount) / previous.amount;
      result.push({
        name: g.name,
        previousAmount: previous.amount,
        currentAmount: last.amount,
        changeRate,
        previousDate: previous.date,
        currentDate: last.date,
        subscriptionId: g.subscriptionId,
      });
    }
  }

  // 변동률 기준 순으로 정렬 (큰 변동 우선)
  result.sort((a, b) => Math.abs(b.changeRate) - Math.abs(a.changeRate));

  return result;
}

// ============================================================================
// 해지 의심 감지
// ============================================================================

/**
 * 해지 의심 감지 결과
 */
export interface CancellationSuspect {
  name: string;
  subscriptionId: string;
  lastPaymentDate: string;
  expectedPaymentDate: string | null;  // 다음 예상 결제일
  daysPastExpected: number;            // 예상 결제일로부터 지난 일수
  monthlyAmount: number;
  monthsSinceLastPayment: number;      // 마지막 결제 후 경과된 개월 수
}

/**
 * 마지막 결제 후 예정 결제일에서 5일 이상 지났는데 새 결제가 없으면
 * "해지했나요?" 대상으로 반환한다.
 */
export function detectCancellationSuspects(
  groups: SubscriptionGroup[],
  today: Date,
): CancellationSuspect[] {
  const result: CancellationSuspect[] = [];

  for (const g of groups) {
    if (g.transactions.length === 0) continue;

    const sorted = [...g.transactions].sort((a, b) => a.date.localeCompare(b.date));
    const lastPayment = sorted[sorted.length - 1];
    const lastPaymentDate = new Date(lastPayment.date);

    // 다음 결제 예정일 계산
    const nextPaymentDateResult = nextPaymentDate(
      {
        period: g.period,
        dayOfMonth: g.dayOfMonth,
        month: g.month,
        dayOfWeek: g.dayOfWeek,
      },
      lastPaymentDate,
    );

    if (!nextPaymentDateResult) continue;

    const expectedDate = nextPaymentDateResult;
    const daysPast = daysUntil(lastPaymentDate, today); // 마지막 결제로부터 지난 일수
    const expectedDaysPast = daysUntil(expectedDate, today);

    // 마지막 결제일이 expectedDate보다 5일 이상 지났고, 새 결제가 없음
    // 즉, 마지막 결제일로부터 expectedDate 경과 후 5일 이상
    if (expectedDaysPast >= 5) {
      // 마지막 결제 후 경과된 개월 수
      const lastY = lastPayment.date.slice(0, 4);
      const lastM = lastPayment.date.slice(5, 7);
      const todayY = today.getFullYear();
      const todayM = today.getMonth() + 1;
      const monthsSince = (todayY - parseInt(lastY)) * 12 + (todayM - parseInt(lastM));

      result.push({
        name: g.name,
        subscriptionId: g.subscriptionId,
        lastPaymentDate: lastPayment.date,
        expectedPaymentDate: nextPaymentDateResult.toISOString().slice(0, 10),
        daysPastExpected: expectedDaysPast,
        monthlyAmount: g.monthlyEquivalent,
        monthsSinceLastPayment: monthsSince,
      });
    }
  }

  // 지난 일수 기준 내림차순 (가장 오래 지난 것부터)
  result.sort((a, b) => b.daysPastExpected - a.daysPastExpected);

  return result;
}

// ============================================================================
// 중복 구독 감지
// ============================================================================

/**
 * 중복 구독 감지 결과
 */
export interface DuplicateSubscriptionGroup {
  category: string;
  subscriptions: SubscriptionGroup[];
  count: number;
  totalMonthlyAmount: number;     // 월 환산 합계
  totalAnnualAmount: number;      // 실제 납부 합계 (연간 구독 포함)
}

/**
 * 같은 카테고리에 활성 구독이 2개 이상이면 묶어서 반환한다.
 */
export function detectDuplicateSubscriptions(
  groups: SubscriptionGroup[],
  categories: Record<string, string>,
): DuplicateSubscriptionGroup[] {
  // 카테고리별 그룹
  const byCategory = new Map<string, SubscriptionGroup[]>();

  for (const g of groups) {
    // 카테고리 정보가 있으면 사용, 없으면 '기타'
    const cat = g.transactions[0]?.category || '기타';
    if (!byCategory.has(cat)) byCategory.set(cat, []);
    byCategory.get(cat)!.push(g);
  }

  const result: DuplicateSubscriptionGroup[] = [];

  for (const [category, subs] of byCategory) {
    if (subs.length < 2) continue;

    const totalMonthly = subs.reduce((s, g) => s + g.monthlyEquivalent, 0);
    const totalAnnual = subs.reduce((s, g) => s + g.amount, 0);

    result.push({
      category,
      subscriptions: subs,
      count: subs.length,
      totalMonthlyAmount: totalMonthly,
      totalAnnualAmount: totalAnnual,
    });
  }

  // 구독 수 기준 내림차순
  result.sort((a, b) => b.count - a.count);

  return result;
}

// ============================================================================
// 전체 인사이트 요약
// ============================================================================

/**
 * 모든 구독 인사이트 요약
 */
export interface SubscriptionInsightsData {
  candidates: SubscriptionCandidate[];       // 구독 후보
  priceChanges: PriceChange[];               // 가격 변동
  cancellationSuspects: CancellationSuspect[]; // 해지 의심
  duplicateGroups: DuplicateSubscriptionGroup[]; // 중복 구독
  hasAnyAlert: boolean;                      // 알림이 하나라도 있는지
}

/**
 * 전체 거래로부터 구독 인사이트를 생성한다.
 */
export function computeSubscriptionInsights(
  transactions: Transaction[],
  groups: SubscriptionGroup[],
  today: Date,
): SubscriptionInsightsData {
  const candidates = detectSubscriptionCandidates(transactions);
  const priceChanges = detectPriceChanges(groups);
  const cancellationSuspects = detectCancellationSuspects(groups, today);
  const duplicateGroups = detectDuplicateSubscriptions(groups, {});

  return {
    candidates,
    priceChanges,
    cancellationSuspects,
    duplicateGroups,
    hasAnyAlert: candidates.length > 0 || priceChanges.length > 0 ||
      cancellationSuspects.length > 0 || duplicateGroups.length > 0,
  };
}
