'use client';

import { useState, useEffect, useCallback } from 'react';
import { Transaction, MonthProjection, CategorySummary, ProjectionMode, Mode } from '@/lib/types';
import { loadData, saveData, addTransactions, replaceTransactions, updateCategory, setMonth } from '@/lib/db';
import { transactionsInMonth, categorySummary, computeProjection, monthOf, monthStart, monthEnd, daysInMonth, daysPassed } from '@/lib/stats';
import { computeSubscriptionSummary, enrichWithNextPayment, getUpcomingPayments, getThisMonthSubscriptionPaymentDates, UpcomingPayment, SubscriptionGroup } from '@/lib/subscriptions';
import { formatMonth, formatNumber, deltaText } from '@/lib/format';
import CumulativeChart from '@/components/CumulativeChart';
import DailyChart from '@/components/DailyChart';
import TransactionList from '@/components/TransactionList';
import CategoryPieChart from '@/components/CategoryPieChart';
import MonthProjectionComponent from '@/components/MonthProjection';
import DataInput from '@/components/DataInput';
import EditTransactionModal from '@/components/EditTransactionModal';
import SubscriptionList from '@/components/SubscriptionList';
import SubscriptionInsightsCard from '@/components/SubscriptionInsights';
import SubscriptionReport from '@/components/SubscriptionReport';
import { detectSubscriptionCandidates, detectPriceChanges, detectCancellationSuspects, detectDuplicateSubscriptions, SubscriptionInsightsData } from '@/lib/subscriptionInsights';

const DEFAULT_CATEGORIES: Record<string, string> = {
  '식비': '#EF4444',
  '배달': '#F97316',
  '패스트푸드': '#F59E0B',
  '식당': '#84CC16',
  '카페': '#22C55E',
  '구독': '#06B6D4',
  '통신': '#0EA5E9',
  '교통': '#6366F1',
  '의료': '#8B5CF6',
  '보험': '#A855F7',
  '쇼핑': '#EC4899',
  '취미·여가': '#14B8A6',
  '해외결제': '#64748B',
  '기타': '#78716C',
};

const DEMO_TRANSACTIONS: Transaction[] = [
  // 11월 일별 지출 (일시불)
  { id: 'd1', date: '2026-11-02', description: '마트 장보기', amount: 45000, category: '식비', type: 'one-time' },
  { id: 'd2', date: '2026-11-03', description: '배민 치킨', amount: 22000, category: '배달', type: 'one-time' },
  { id: 'd3', date: '2026-11-04', description: '스타벅스', amount: 5500, category: '카페', type: 'one-time' },
  { id: 'd4', date: '2026-11-05', description: '지하철', amount: 1250, category: '교통', type: 'one-time' },
  { id: 'd5', date: '2026-11-06', description: '외식 (한정식)', amount: 38000, category: '식당', type: 'one-time' },
  { id: 'd6', date: '2026-11-07', description: '쿠팡 쇼핑', amount: 32000, category: '쇼핑', type: 'one-time' },
  { id: 'd7', date: '2026-11-08', description: '병원 진료비', amount: 15000, category: '의료', type: 'one-time' },
  { id: 'd8', date: '2026-11-09', description: '편의점', amount: 8500, category: '식비', type: 'one-time' },
  { id: 'd9', date: '2026-11-10', description: '택시', amount: 6800, category: '교통', type: 'one-time' },
  { id: 'd10', date: '2026-11-11', description: '영화관', amount: 28000, category: '취미·여가', type: 'one-time' },
  { id: 'd11', date: '2026-11-12', description: '점심 (도시락)', amount: 8000, category: '식비', type: 'one-time' },
  { id: 'd12', date: '2026-11-13', description: '술자리', amount: 45000, category: '식비', type: 'one-time' },
  { id: 'd13', date: '2026-11-14', description: '온라인 쇼핑', amount: 18000, category: '쇼핑', type: 'one-time' },
  { id: 'd14', date: '2026-11-15', description: '카페2', amount: 4500, category: '카페', type: 'one-time' },
  // 할부
  { id: 'i1', date: '2026-11-01', description: '냉장고 할부 (12개월)', amount: 83333, category: '쇼핑', type: 'installment', installmentMonths: 12, installmentTotal: 1000000, installmentPaid: 0, installmentInstallNo: 1 },
  { id: 'i2', date: '2026-11-05', description: '세탁기 할부 (6개월)', amount: 50000, category: '쇼핑', type: 'installment', installmentMonths: 6, installmentTotal: 300000, installmentPaid: 0, installmentInstallNo: 1 },
  // 구독
  { id: 's1', date: '2026-11-15', description: 'YouTube Premium', amount: 12900, category: '구독', type: 'subscription', subscriptionId: 'sub1', repeatRule: { period: 'monthly', dayOfMonth: 15 } },
  { id: 's2', date: '2026-11-10', description: 'Netflix', amount: 17000, category: '구독', type: 'subscription', subscriptionId: 'sub2', repeatRule: { period: 'monthly', dayOfMonth: 10 } },
  { id: 's3', date: '2026-11-01', description: '통신요금 (SKT)', amount: 85000, category: '통신', type: 'subscription', subscriptionId: 'sub3', repeatRule: { period: 'monthly', dayOfMonth: 1 } },
];

function todayYYYYMM(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function prevMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function nextMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const MONTH_LABELS: Record<string, string> = {
  '2026-11': '2026년 11월',
  '2026-12': '2026년 12월',
};

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}년 ${m}월`;
}

export default function Home() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>(DEFAULT_CATEGORIES);
  const [month, setMonthState] = useState<string>('');
  const [todayDay, setTodayDay] = useState<number>(0);
  const [todayStr, setTodayStr] = useState<string>('');
  const [projectionMode, setProjectionMode] = useState<ProjectionMode>('daily-average');
  const [chartMode, setChartMode] = useState<Mode>('full');
  const [tab, setTab] = useState<'all' | 'installments' | 'subscriptions' | 'one-time'>('all');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [selectedCategories, setSelectedSelectedCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  // 데모 데이터 초기화
  const initDemo = useCallback(() => {
    setTransactions(DEMO_TRANSACTIONS);
    saveData({ transactions: DEMO_TRANSACTIONS, categories: DEFAULT_CATEGORIES, month: todayYYYYMM() });
  }, []);

  // 오늘 날짜 초기화 (클라이언트에서만)
  useEffect(() => {
    const d = new Date();
    setTodayDay(d.getDate());
    setTodayStr(d.toISOString().slice(0, 10));
  }, []);

  // 첫 로딩: IndexedDB에서 불러오거나 데모
  useEffect(() => {
    let cancelled = false;

    // 거래 데이터에서 가장 최근 날짜 기준으로 월 추출
    const deriveMonthFromTx = (txs: Transaction[]): string => {
      if (txs.length === 0) return '';
      const sorted = [...txs].sort((a, b) => b.date.localeCompare(a.date));
      return sorted[0].date.slice(0, 7);
    };

    const setCurrentMonth = () => {
      if (!cancelled && month === '') {
        const d = new Date();
        const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        setMonthState(m);
      }
    };
    loadData().then((data) => {
      if (cancelled) return;
      if (data && data.transactions && data.transactions.length > 0) {
        setTransactions(data.transactions);
        if (data.categories) setCategories(data.categories);
        // 저장된 month 대신 실제 거래 날짜 기준으로 month 설정
        const derivedMonth = deriveMonthFromTx(data.transactions);
        if (derivedMonth) {
          setMonthState(derivedMonth);
        } else if (data.month) {
          setMonthState(data.month);
        } else {
          setCurrentMonth();
        }
      } else {
        initDemo();
        setCurrentMonth();
      }
      setLoading(false);
    }).catch(() => {
      if (!cancelled) {
        initDemo();
        setCurrentMonth();
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, []);

  const monthTransactions = transactionsInMonth(transactions, month);
  console.log('[MonthDebug] month:', month, 'filtered count:', monthTransactions.length, 'total tx:', transactions.length);
  if (monthTransactions.length > 0) {
    console.log('[MonthDebug] sample dates:', monthTransactions.slice(0, 3).map(t => t.date));
  }
  const categoryFilteredTransactions = selectedCategories.length === 0
    ? monthTransactions
    : monthTransactions.filter((t) => selectedCategories.includes(t.category));
  const total = categoryFilteredTransactions.reduce((s, t) => s + t.amount, 0);
  const passed = daysPassed(month, todayDay);
  const currentMonth = todayStr ? todayStr.slice(0, 7) : '';
  const projection = computeProjection(transactions, month, categories, projectionMode, todayStr, currentMonth);
  const catSummary = categorySummary(transactions, month, categories);
  const prevTotal = (() => {
    const pm = prevMonth(month);
    const pt = transactionsInMonth(transactions, pm);
    return pt.reduce((s, t) => s + t.amount, 0);
  })();

  const [subscriptionData, setSubscriptionData] = useState<{
    enrichedSubs: (SubscriptionGroup & { nextPayment: { date: string; daysRemaining: number } | null })[];
    upcomingPayments: UpcomingPayment[];
    subscriptionPaymentDates: Map<string, { name: string; amount: number; isAnnual: boolean }>;
  } | null>(null);

  const [reportData, setReportData] = useState<{
    subscriptions: SubscriptionGroup[];
    thisMonthTotal: number;
    lastMonthTotal: number;
    month: string;
    candidates: { name: string; months: string[] }[];
    priceChanges: { name: string; previousAmount: number; currentAmount: number; changeRate: number; previousDate: string; currentDate: string }[];
    cancellationSuspects: { name: string; lastPaymentDate: string; daysPastExpected: number }[];
    duplicateGroups: { category: string; count: number; subscriptions: string[] }[];
  } | null>(null);

  // 구독 관련 계산 (클라이언트에서만)
  useEffect(() => {
    if (transactions.length === 0) return;
    const summary = computeSubscriptionSummary(transactions);
    const enriched = enrichWithNextPayment(summary.groups, new Date());
    const upcoming = getUpcomingPayments(summary.groups, new Date());
    const paymentDates = getThisMonthSubscriptionPaymentDates(summary.groups, month, new Date());
    
    // 전월 구독 합계
    const prevMonthStr = prevMonth(month);
    const lastMonthTx = transactionsInMonth(transactions, prevMonthStr);
    const lastMonthSubs = lastMonthTx.filter(t => t.type === 'subscription');
    const lastMonthTotal = lastMonthSubs.reduce((s, t) => s + t.amount, 0);
    
    // 이번 달 구독 합계
    const thisMonthTx = transactionsInMonth(transactions, month);
    const thisMonthSubs = thisMonthTx.filter(t => t.type === 'subscription');
    const thisMonthTotal = thisMonthSubs.reduce((s, t) => s + t.amount, 0);

    setSubscriptionData({
      enrichedSubs: enriched,
      upcomingPayments: upcoming,
      subscriptionPaymentDates: paymentDates,
    });

    // 리포트 데이터 준비
    const candidates = detectSubscriptionCandidates(transactions).map(c => ({
      name: c.name,
      months: c.months,
    }));
    const priceChanges = detectPriceChanges(summary.groups).map(p => ({
      name: p.name,
      previousAmount: p.previousAmount,
      currentAmount: p.currentAmount,
      changeRate: p.changeRate,
      previousDate: p.previousDate,
      currentDate: p.currentDate,
    }));
    const cancellationSuspects = detectCancellationSuspects(summary.groups, new Date()).map(s => ({
      name: s.name,
      lastPaymentDate: s.lastPaymentDate,
      daysPastExpected: s.daysPastExpected,
    }));
    const duplicateGroups = detectDuplicateSubscriptions(summary.groups, categories).map(d => ({
      category: d.category,
      count: d.count,
      subscriptions: d.subscriptions.map(s => s.name),
    }));

    setReportData({
      subscriptions: summary.groups,
      thisMonthTotal,
      lastMonthTotal,
      month,
      candidates,
      priceChanges,
      cancellationSuspects,
      duplicateGroups,
    });
  }, [transactions, month, categories]);

  const handleAdd = useCallback((txs: Transaction[]) => {
    addTransactions(txs);
    setTransactions(prev => [...prev, ...txs]);
  }, []);

  const handlePaste = useCallback((txs: Transaction[]) => {
    addTransactions(txs);
    setTransactions(prev => [...prev, ...txs]);
  }, []);

  const handleFile = useCallback((txs: Transaction[]) => {
    addTransactions(txs);
    setTransactions(prev => [...prev, ...txs]);
  }, []);

  const handleConvertToSubscription = useCallback((txs: Transaction[]) => {
    // 해당 거래들의 type을 'subscription'으로 변경, subscriptionId 부여
    const updated = txs.map(tx => ({
      ...tx,
      type: 'subscription' as const,
      subscriptionId: tx.subscriptionId || crypto.randomUUID(),
      repeatRule: tx.repeatRule || { period: 'monthly', dayOfMonth: 15 },
    }));
    // 전체 거래에서 업데이트
    const newTransactions = transactions.map(t => {
      if (updated.some(u => u.id === t.id)) {
        return updated.find(u => u.id === t.id)!;
      }
      return t;
    });
    replaceTransactions(newTransactions);
    setTransactions(newTransactions);
  }, [transactions]);

  const handleDelete = useCallback((id: string) => {
    replaceTransactions(transactions.filter(t => t.id !== id));
    setTransactions(prev => prev.filter(t => t.id !== id));
  }, [transactions]);

  const handleEdit = useCallback((tx: Transaction) => {
    setEditingTx(tx);
  }, []);

  const handleEditClose = useCallback(() => {
    setEditingTx(null);
  }, []);

  const handleEditSave = useCallback((updatedTx: Transaction) => {
    replaceTransactions(transactions.map(t => t.id === updatedTx.id ? updatedTx : t));
    setTransactions(prev => prev.map(t => t.id === updatedTx.id ? updatedTx : t));
    setEditingTx(null);
  }, [transactions]);

  // 구독 수정
  const [editingSub, setEditingSub] = useState<SubscriptionGroup | null>(null);
  const handleEditSubscription = useCallback((sub: SubscriptionGroup) => {
    setEditingSub(sub);
  }, []);
  const handleEditSubscriptionClose = useCallback(() => {
    setEditingSub(null);
  }, []);
  const handleEditSubscriptionSave = useCallback((updatedSub: SubscriptionGroup) => {
    console.log('[page] handleEditSubscriptionSave 호출:', { subscriptionId: updatedSub.subscriptionId, name: updatedSub.name });
    // 동일 subscriptionId를 가진 모든 거래 업데이트
    const subTxs = transactions.filter(tx => tx.type === 'subscription');
    console.log('[page] 전체 구독 거래 수:', subTxs.length);
    console.log('[page] 구독 거래들의 subscriptionId:', subTxs.map(t => t.subscriptionId));
    const updatedTransactions = transactions.map(tx => {
      if (tx.type === 'subscription' && tx.subscriptionId === updatedSub.subscriptionId) {
        console.log('[page] 거래 업데이트:', tx.id, tx.description, '→', updatedSub.name, updatedSub.amount);
        const period: 'monthly' | 'yearly' = updatedSub.period === 'monthly' ? 'monthly' : 'yearly';
        return {
          ...tx,
          description: updatedSub.name,
          amount: updatedSub.amount,
          repeatRule: {
            period,
            dayOfMonth: updatedSub.dayOfMonth,
          },
        } as Transaction;
      }
      return tx;
    });
    // 업데이트 확인: id 기준으로 직접 비교
    let updatedCount = 0;
    for (const newTx of updatedTransactions) {
      const oldTx = transactions.find(t => t.id === newTx.id);
      if (oldTx && newTx.description !== oldTx.description) {
        updatedCount++;
        console.log('[page] 변경 확인:', newTx.id, oldTx.description, '→', newTx.description);
      }
    }
    console.log('[page] 실제 업데이트된 거래 수:', updatedCount);
    replaceTransactions(updatedTransactions);
    setTransactions(updatedTransactions);
    console.log('[page] 저장 후 거래 샘플 (첫 번째 구독):', updatedTransactions.find(t => t.type === 'subscription' && t.subscriptionId === updatedSub.subscriptionId));
    setEditingSub(null);
  }, [transactions]);

  const handleClearAll = useCallback(() => {
    if (confirm('정말 모든 데이터를 삭제하시겠습니까?')) {
      replaceTransactions([]);
      setTransactions([]);
    }
  }, []);

  const handleCategoryUpdate = useCallback((cat: string, color: string) => {
    updateCategory(cat, color);
    setCategories(prev => ({ ...prev, [cat]: color }));
  }, []);

  const handleMonthChange = useCallback((newMonth: string) => {
    console.log('[MonthDebug] handleMonthChange:', newMonth);
    setMonthState(newMonth);
    setMonth(newMonth);
  }, []);

  if (loading) {
    return (
      <div className="loading-state">
        <div className="loading-spinner" />
        <p>데이터를 불러오는 중...</p>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <h1 className="page-title">지출 시각화</h1>
          <p className="page-sub">월말 예상 · 누적 그래프 · 카테고리 요약</p>
        </div>
        <div className="month-nav">
          <button className="month-btn" onClick={() => { console.log('[MonthDebug] prev clicked, current:', month); handleMonthChange(prevMonth(month)); }}>◀</button>
          <span className="month-label">{monthLabel(month)}</span>
          <button className="month-btn" onClick={() => { console.log('[MonthDebug] next clicked, current:', month); handleMonthChange(nextMonth(month)); }}>▶</button>
        </div>
      </header>

      <div className="chart-section">
        <CumulativeChart
          month={month}
          transactions={categoryFilteredTransactions}
          projection={projection}
          todayDay={todayDay}
          onModeChange={setChartMode}
          currentMonth={currentMonth}
          subscriptionPaymentDates={subscriptionData?.subscriptionPaymentDates}
        />
        <DailyChart
          month={month}
          transactions={categoryFilteredTransactions}
          todayDay={todayDay}
          currentMonth={currentMonth}
        />
      </div>

      <div className="bottom-grid">
        <div className="left-col">
          <TransactionList
            month={month}
            transactions={monthTransactions}
            activeTab={tab}
            onTabChange={setTab}
            onDelete={handleDelete}
            onEdit={handleEdit}
            selectedCategories={selectedCategories}
            onCategoryFilter={setSelectedSelectedCategories}
          />
          <DataInput
            currentMonth={month}
            categories={categories}
            onAdd={handleAdd}
            onPaste={handlePaste}
            onFile={handleFile}
          />
        </div>
        <div className="right-col">
          <MonthProjectionComponent
            projection={projection}
            prevTotal={prevTotal}
            mode={projectionMode}
            onModeChange={setProjectionMode}
            month={month}
          />
          <CategoryPieChart
            month={month}
            summary={catSummary}
            total={total}
          />
          <SubscriptionInsightsCard
            month={month}
            transactions={transactions}
            groups={subscriptionData?.enrichedSubs ?? []}
            onConvertToSubscription={handleConvertToSubscription}
            today={new Date()}
          />
          <SubscriptionList
            month={month}
            transactions={transactions}
            today={new Date()}
            enrichedSubs={subscriptionData?.enrichedSubs}
            upcomingPayments={subscriptionData?.upcomingPayments}
            priceChanges={reportData?.priceChanges}
            onEditSubscription={handleEditSubscription}
            onSaveSubscription={handleEditSubscriptionSave}
            editingSub={editingSub}
            onEditSubscriptionClose={handleEditSubscriptionClose}
          />
          {reportData && (
            <SubscriptionReport
              data={reportData}
              today={new Date()}
            />
          )}
        </div>
      </div>

      {editingTx && (
        <EditTransactionModal
          tx={editingTx}
          onClose={handleEditClose}
          onSave={handleEditSave}
        />
      )}

      <footer className="page-footer">
        <p className="footer-note">데이터는 브라우저 IndexedDB에 저장됩니다.</p>
        <button className="sample-btn" onClick={initDemo}>샘플 데이터 다시 넣기</button>
        <button className="danger-btn" onClick={handleClearAll}>모든 데이터 삭제</button>
      </footer>
    </div>
  );
}
