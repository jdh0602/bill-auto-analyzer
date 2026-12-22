import { Transaction, MonthProjection, CategorySummary, ProjectionMode } from './types';

/** YYYY-MM 문자열 */
export function monthOf(date: string): string {
  return date.slice(0, 7);
}
export function monthStart(month: string): string {
  return month + '-01';
}
export function monthEnd(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, '0')}-${String(last).padStart(2, '0')}`;
}
export function daysInMonth(month: string): number {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}
export function daysPassed(month: string, todayDay: number, currentMonth?: string): number {
  // 현재 달이면 오늘까지, 이전 달이면 그 달 전체 일수
  if (currentMonth && month !== currentMonth) {
    return daysInMonth(month);
  }
  return Math.max(1, todayDay);
}

/** 월별 거래 필터링 */
export function transactionsInMonth(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((t) => t.date.slice(0, 7) === month);
}

/** 일별 지출 집계 (그달 범위를 모두 포함, 없는 날은 0) */
export function dailyAggregates(transactions: Transaction[], month: string): { date: string; amount: number }[] {
  const days = daysInMonth(month);
  const map: Record<string, number> = {};
  for (let d = 1; d <= days; d++) {
    map[`${month}-${String(d).padStart(2, '0')}`] = 0;
  }
  for (const t of transactionsInMonth(transactions, month)) {
    map[t.date] = (map[t.date] || 0) + t.amount;
  }
  return Object.entries(map)
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** 카테고리 요약 */
export function categorySummary(
  transactions: Transaction[],
  month: string,
  categories: Record<string, string>,
): CategorySummary[] {
  const map: Record<string, { total: number; count: number }> = {};
  for (const t of transactionsInMonth(transactions, month)) {
    const c = t.category;
    if (!map[c]) map[c] = { total: 0, count: 0 };
    map[c].total += t.amount;
    map[c].count += 1;
  }
  const total = Object.values(map).reduce((s, v) => s + v.total, 0);
  return Object.entries(map)
    .map(([category, v]) => ({
      category,
      color: categories[category] || '#888888',
      total: v.total,
      count: v.count,
      share: total > 0 ? (v.total / total) * 100 : 0,
    }))
    .sort((a, b) => b.total - a.total);
}

/** 할부 건에서 해당 월에 납부할 할부 회차 원금 계산
 * - installmentMonths: 전체 개월 수
 * - installmentTotal: 할부 총액
 * - installmentInstallNo: 이번 회차 번호 (1부터)
 * - 이번 달에 납부 예정인 할부금 = installmentTotal / installmentMonths
 * - 단, 이미 과거에 납부한 회차는 제외 (installmentPaid로 넘긴 금액도 고려)
 */
function installmentDueForMonth(
  t: Transaction,
  month: string,
): number | null {
  if (t.type !== 'installment' || t.installmentMonths == null || t.installmentTotal == null) return null;
  if (t.installmentMonths <= 0 || t.installmentTotal <= 0) return null;

  const monthly = Math.round(t.installmentTotal / t.installmentMonths);
  const startMonth = monthOf(t.date);
  const [ys, ms] = startMonth.split('-').map(Number);
  const [ym, mm] = month.split('-').map(Number);

  // 개월 차이
  const diffMonths = (ym - ys) * 12 + (mm - ms);
  if (diffMonths < 0 || diffMonths >= t.installmentMonths) return null; // 범위 밖

  const expectedPaidInstallNo = diffMonths + 1; // 이번 달까지 내야 하는 회차
  const paidNo = t.installmentInstallNo ?? expectedPaidInstallNo;

  // 이번 달 납부 예정 회차 번호가 이미 지났으면 0
  if (expectedPaidInstallNo < paidNo && t.installmentPaid && t.installmentPaid > 0) {
    // 이미 납부한 금액이 회차×monthly 보다 크면 이미 지나간 것
  }

  // 이번 달에 해당하는 회차 납부 예정액
  const thisMonthInstallNo = diffMonths + 1;
  if (thisMonthInstallNo > t.installmentMonths) return null;

  // installmentPaid가 현재 회차까지 납부한 금액이면, 이번 회차 원금은 패스?
  // 간단히: 이번 달 할부 금 = monthly, 단 installmentPaid >= thisMonthInstallNo * monthly 면 이미 납부.
  const alreadyPaidForThis = t.installmentPaid ?? 0;
  if (alreadyPaidForThis >= thisMonthInstallNo * monthly) return 0;

  return monthly;
}

/** 구독 건에서 해당 월 결제 예정 금액
 * - repeatRule.period === 'monthly' && dayOfMonth 설정 시
 * - 해당 월의 dayOfMonth일에 결제되는 구독 금액의 해당 월 합산
 * - date가 이미 지났으면 이번 달은 이미 결제됨 → 0
 * - dayOfMonth가 오늘 이후면 예정, 이전이면 확정(이미 장부에 있는지 여부로 판단)
 */
function subscriptionDueForMonth(
  t: Transaction,
  month: string,
  today: Date,
): number | null {
  if (t.type !== 'subscription') return null;
  const rule = t.repeatRule;
  if (!rule || rule.period !== 'monthly') return null;
  const day = rule.dayOfMonth;
  if (day == null) return null;

  const todayStr = monthOf(today.toISOString());
  const startMonth = monthOf(t.date);

  // 구독 시작월부터 현재 달까지 매월 발생. 단 해당 월의 dayOfMonth가 이미 지났으면 확정.
  const [ym, mm] = month.split('-').map(Number);
  const monthLastDay = new Date(ym, mm, 0).getDate();
  const dayInMonth = Math.min(day, monthLastDay);
  const dateThisMonth = `${month}-${String(dayInMonth).padStart(2, '0')}`;
  const dateMs = new Date(ym, mm - 1, dayInMonth).getTime();

  const todayMs = today.getTime();
  // 이번 달 결제일이 오늘 이전이면 이미 확정(장부에 있어야 함), 이후면 예정
  const isFuture = dateMs > todayMs;

  if (isFuture && todayStr === month) {
    return t.amount; // 예정
  }
  // 이미 지난 달 결제거나 오늘 이전이면 확정되어 있을 것이므로 여기서는 '예정' 집계에서 제외
  return null;
}

/** 월말 예상 계산 */
export function computeProjection(
  transactions: Transaction[],
  month: string,
  categories: Record<string, string>,
  mode: ProjectionMode,
  todayStr: string,
  currentMonth?: string,
): MonthProjection {
  // todayStr: YYYY-MM-DD 또는 YYYY-MM 형식. 없으면 구독 예정 계산 불가(0 처리).
  let todayMs: number | null = null;
  let todayDate: Date;
  if (todayStr) {
    todayMs = new Date(todayStr.slice(0, 10) + 'T12:00:00').getTime();
    todayDate = new Date(todayMs);
  } else {
    // SSR이나 today 정보 없을 때: 모든 날짜를 '과거'로 간주해 구독 예정 = 0
    todayDate = new Date('2099-12-31T12:00:00');
  }

  const monthTx = transactionsInMonth(transactions, month);
  const confirmed = monthTx.reduce((s: number, t: Transaction) => s + t.amount, 0);

  // 남은 할부 (그달에 납부 예정인 할부 회차 원금)
  let remainingInstallments = 0;
  // 구독별 최근 거래 (최신 금액 기준으로 예정액 계산)
  const latestSubs = new Map<string, Transaction>();

  for (const t of transactions) {
    if (t.type === 'installment') {
      const due = installmentDueForMonth(t, month);
      if (due != null && due > 0) remainingInstallments += due;
    }
    if (t.type === 'subscription' && t.subscriptionId) {
      const latest = latestSubs.get(t.subscriptionId);
      if (!latest || t.date > latest.date) latestSubs.set(t.subscriptionId, t);
    }
  }

  let remainingSubscriptions = 0;
  for (const s of latestSubs.values()) {
    if (monthOf(s.date) >= month) continue; // 이번 달 결제분은 이미 확정 지출에 포함됨
    const due = subscriptionDueForMonth(s, month, todayDate);
    if (due != null && due > 0) remainingSubscriptions += due;
  }

  // 변동지출 예상
  let variableEstimate = 0;
  if (mode === 'daily-average') {
    const passed = daysPassed(month, todayDate.getDate(), currentMonth);
    const remainingDays = Math.max(0, daysInMonth(month) - passed);
    if (passed > 0) {
      const dailyAvg = confirmed / passed;
      variableEstimate = Math.round(dailyAvg * remainingDays);
    }
  } else if (mode === 'latest-month') {
    // 지난 달 전체 지출을 이번 달 남은 기간 추정치로 사용 (간단히)
    const [ly, lm] = (Number(month.slice(0, 4)) - 1 + '-' + month.slice(4) as string).split('-').map(Number);
    // 간이: 지난 달 데이터가 있으면 그 달 총액 × (남은일수/전체일수)
    const prevMonth = `${ly}-${String(lm).padStart(2, '0')}`;
    const prevTx = transactionsInMonth(transactions, prevMonth);
    if (prevTx.length > 0) {
      const prevTotal = prevTx.reduce((s, t) => s + t.amount, 0);
      const remainingDays = Math.max(0, daysInMonth(month) - daysPassed(month, todayDate.getDate(), currentMonth));
      const prevDays = daysInMonth(prevMonth);
      variableEstimate = Math.round((prevTotal / prevDays) * remainingDays);
    }
  }

  const total = confirmed + remainingInstallments + remainingSubscriptions + variableEstimate;

  return {
    month,
    confirmed,
    remainingInstallments,
    remainingSubscriptions,
    variableEstimate,
    total,
    breakdown: {
      confirmed,
      installments: remainingInstallments,
      subscriptions: remainingSubscriptions,
      variable: variableEstimate,
    },
  };
}

/** 해당 월 총 지출 대비 할부·구독이 차지하는 비중이 큰지 확인 (비고) */
export function hasLargeInstallmentOrSub(transactions: Transaction[], month: string): boolean {
  let installOrSub = 0;
  for (const t of transactionsInMonth(transactions, month)) {
    if (t.type === 'installment' || t.type === 'subscription') installOrSub += t.amount;
  }
  const total = transactionsInMonth(transactions, month).reduce((s, t) => s + t.amount, 0);
  return total > 0 && installOrSub / total > 0.15;
}
