'use client';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  ChartData,
  ChartOptions,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import { useState, useMemo } from 'react';
import { Transaction, MonthProjection, Mode } from '@/lib/types';
import { dailyAggregates, daysInMonth, daysPassed, monthOf } from '@/lib/stats';
import { formatNumber } from '@/lib/format';

ChartJS.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, Title, Tooltip, Legend);
interface CumulativeChartProps {
  month: string;
  transactions: Transaction[];
  projection?: MonthProjection;
  todayDay: number;
  onModeChange?: (mode: Mode) => void;
  currentMonth?: string;
  subscriptionPaymentDates?: Map<string, { name: string; amount: number; isAnnual: boolean }>;
}

export default function CumulativeChart({
  month,
  transactions,
  projection,
  todayDay,
  onModeChange,
  currentMonth,
  subscriptionPaymentDates,
}: CumulativeChartProps) {
  const [mode, setMode] = useState<Mode>('full');

  const days = daysInMonth(month);
  const passed = daysPassed(month, todayDay, currentMonth);
  const daily = dailyAggregates(transactions, month);

  // 누적 확정 배열
  const cumConfirmed = useMemo(() => {
    const arr: number[] = [];
    let acc = 0;
    for (let d = 1; d <= days; d++) {
      const date = `${month}-${String(d).padStart(2, '0')}`;
      acc += daily.find((x) => x.date === date)?.amount ?? 0;
      arr.push(acc);
    }
    return arr;
  }, [daily, days]);

  // 누적 예상 배열
  const cumProjected = useMemo(() => {
    const arr: number[] = [];
    let acc = 0;
    for (let d = 1; d <= days; d++) {
      // 이번 달 확정까지
      const date = `${month}-${String(d).padStart(2, '0')}`;
      acc += daily.find((x) => x.date === date)?.amount ?? 0;
      // d일이 지난 날이면 (오늘 이전) 아직 추가 없을 수도 있고,
      // d일이 미래면 예상 추가분을 월 quota로 배분
      if (d > passed) {
        let extra = 0;
        if (mode === 'full') {
          // 변동지출 일평균 분량
          const remainingDays = days - passed;
          if (remainingDays > 0 && passed > 0) {
            const dailyAvg = cumConfirmed[passed - 1] / passed;
            extra = Math.round(dailyAvg);
          }
          // 할부·구독 예정
          if (projection) {
            const installSubTotal = projection.breakdown.installments + projection.breakdown.subscriptions;
            extra += Math.round(installSubTotal / (days - passed));
          }
        } else {
          // installment-sub-only: 할부·구독만 균등 분배
          if (projection) {
            const installSubTotal = projection.breakdown.installments + projection.breakdown.subscriptions;
            if (days - passed > 0) extra = Math.round(installSubTotal / (days - passed));
          }
        }
        acc += extra;
      }
      arr.push(acc);
    }
    return arr;
  }, [days, passed, cumConfirmed, mode, projection]);

  const labels = Array.from({ length: days }, (_, i) => `${i + 1}일`);

  const data: ChartData = {
    labels,
    datasets: [
      {
        type: 'bar' as const,
        label: '일별 지출 (확정)',
        data: daily.map((x) => x.amount),
        backgroundColor: 'rgba(59,130,246,0.65)',
        borderColor: 'rgba(59,130,246,1)',
        borderWidth: 1,
        borderRadius: 2,
        order: 2,
      },
      {
        type: 'line' as const,
        label: '누적 확정',
        data: cumConfirmed,
        borderColor: '#EF4444',
        backgroundColor: 'rgba(239,68,68,0.08)',
        borderWidth: 2.5,
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: true,
        tension: 0.25,
        order: 0,
      },
      {
        type: 'line' as const,
        label: mode === 'full' ? '누적 예상 (변동+할부·구독)' : '누적 예상 (할부·구독만)',
        data: cumProjected,
        borderColor: '#14B8A6',
        backgroundColor: 'rgba(20,184,166,0.05)',
        borderWidth: 2,
        borderDash: [6, 4],
        pointRadius: 0,
        pointHoverRadius: 4,
        fill: false,
        tension: 0.25,
        order: 1,
      },
      // 월간 구독 결제 예정점
      ...(subscriptionPaymentDates && Array.from(subscriptionPaymentDates.entries()).length > 0
        ? [
            // 월간 구독
            {
              type: 'line' as const,
              label: '다가오는 구독 결제',
              data: Array.from(subscriptionPaymentDates.entries())
                .filter(([_, info]) => !info.isAnnual)
                .map(([date, info]) => {
                  const day = parseInt(date.slice(8, 10), 10);
                  return { x: day, y: 0 };
                }),
              borderColor: 'transparent',
              backgroundColor: '#F59E0B',
              pointRadius: 8,
              pointHoverRadius: 12,
              pointStyle: 'circle',
              showLine: false,
              order: 3,
            },
            // 연간 구독 (별도 색상)
            ...(Array.from(subscriptionPaymentDates.entries()).some(([_, info]) => info.isAnnual)
              ? [{
                  type: 'line' as const,
                  label: '연간 구독 결제',
                  data: Array.from(subscriptionPaymentDates.entries())
                    .filter(([_, info]) => info.isAnnual)
                    .map(([date, info]) => {
                      const day = parseInt(date.slice(8, 10), 10);
                      return { x: day, y: 0 };
                    }),
                  borderColor: 'transparent',
                  backgroundColor: '#8B5CF6',
                  pointRadius: 8,
                  pointHoverRadius: 12,
                  pointStyle: 'rect',
                  showLine: false,
                  order: 3,
                }]
              : []),
          ]
        : []),
    ],
  };

  const options: ChartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: {
        position: 'bottom',
        labels: {
          usePointStyle: true,
          padding: 16,
          font: { family: 'sans-serif', size: 12 },
          color: '#3f3f46',
        },
      },
      tooltip: {
        backgroundColor: 'rgba(20,20,20,0.92)',
        titleFont: { family: 'sans-serif', size: 12 },
        bodyFont: { family: 'sans-serif', size: 12 },
        padding: 10,
        cornerRadius: 6,
        callbacks: {
          title: (items) => {
            const item = items[0];
            if (
              (item.dataset.label === '다가오는 구독 결제' || item.dataset.label === '연간 구독 결제') &&
              typeof item.raw === 'object' && item.raw !== null && 'x' in item.raw
            ) {
              const day = (item.raw as { x: number }).x;
              const dateStr = `${month}-${String(day).padStart(2, '0')}`;
              return dateStr;
            }
            const i = item.dataIndex;
            return `${month} ${i + 1}일`;
          },
          label: (ctx) => {
            if (
              (ctx.dataset.label === '다가오는 구독 결제' || ctx.dataset.label === '연간 구독 결제') &&
              typeof ctx.raw === 'object' && ctx.raw !== null && 'x' in ctx.raw
            ) {
              const day = (ctx.raw as { x: number }).x;
              const dateStr = `${month}-${String(day).padStart(2, '0')}`;
              const info = subscriptionPaymentDates?.get(dateStr);
              if (info) {
                const label = ctx.dataset.label === '연간 구독 결제' ? '연간' : '월간';
                return [`${info.name} (${label})`, `${formatNumber(info.amount)}원`];
              }
            }
            const v = ctx.parsed.y;
            return `${ctx.dataset.label}: ${formatNumber(v)}원`;
          },
        },
      },
      datalabels: {
        display: false,
      },
    },
    scales: {
      x: {
        title: { display: true, text: '날짜', color: '#71717a', font: { family: 'sans-serif', size: 11 } },
        ticks: {
          color: '#71717a',
          font: { family: 'sans-serif', size: 10 },
          maxTicksLimit: 15,
          callback: (v) => `${Number(v) + 1}일`,
        },
        grid: { color: 'rgba(0,0,0,0.05)' },
      },
      y: {
        title: { display: true, text: '원', color: '#71717a', font: { family: 'sans-serif', size: 11 } },
        ticks: {
          color: '#71717a',
          font: { family: 'sans-serif', size: 10 },
          callback: (v) => formatNumber(Number(v)),
        },
        grid: { color: 'rgba(0,0,0,0.06)' },
        beginAtZero: true,
      },
    },
  };

  return (
    <div className="chart-card">
      <div className="chart-header">
        <div>
          <h3 className="chart-title">누적 지출 그래프</h3>
          <p className="chart-sub">
            {month} · 오늘 {passed}일차 / 총 {days}일 · 확정{' '}
            {formatNumber(cumConfirmed[passed - 1] || 0)}원
          </p>
        </div>
        <div className="mode-toggle">
          <button
            className={`mode-btn ${mode === 'full' ? 'active' : ''}`}
            onClick={() => setMode('full')}
            aria-pressed={mode === 'full'}
          >
            변동 포함
          </button>
          <button
            className={`mode-btn ${mode === 'installment-sub-only' ? 'active' : ''}`}
            onClick={() => setMode('installment-sub-only')}
            aria-pressed={mode === 'installment-sub-only'}
          >
            할부·구독만
          </button>
        </div>
      </div>
      <div className="chart-wrap">
        <Line data={data as any} options={options as any} />
      </div>
      {mode === 'full' && projection && (
        <div className="projection-note">
          <span>월말 예상 총 <strong>{formatNumber(projection.total)}원</strong></span>
          <span>확정 {formatNumber(projection.breakdown.confirmed)}원 + 할부·구독 {formatNumber(projection.breakdown.installments + projection.breakdown.subscriptions)}원 + 변동예상 {formatNumber(projection.breakdown.variable)}원</span>
        </div>
      )}
      {mode === 'installment-sub-only' && projection && (
        <div className="projection-note">
          <span>할부·구독 예정만: <strong>{formatNumber(projection.breakdown.installments + projection.breakdown.subscriptions)}원</strong></span>
          <span>확정 {formatNumber(projection.breakdown.confirmed)}원 + 할부·구독 {formatNumber(projection.breakdown.installments + projection.breakdown.subscriptions)}원</span>
        </div>
      )}
    </div>
  );
}
