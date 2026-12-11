'use client';

import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  Title,
  Tooltip,
  Legend,
  ChartData,
  ChartOptions,
} from 'chart.js';
import { Chart } from 'react-chartjs-2';
import { Transaction } from '@/lib/types';
import { dailyAggregates, daysInMonth, daysPassed } from '@/lib/stats';
import { formatNumber } from '@/lib/format';

ChartJS.register(CategoryScale, LinearScale, BarController, BarElement, LineController, LineElement, PointElement, Title, Tooltip, Legend);

interface DailyChartProps {
  month: string;
  transactions: Transaction[];
  todayDay: number;
  currentMonth?: string;
}

export default function DailyChart({ month, transactions, todayDay, currentMonth }: DailyChartProps) {
  const days = daysInMonth(month);
  const passed = daysPassed(month, todayDay, currentMonth);
  const daily = dailyAggregates(transactions, month);

  // 일별 평균
  const dailyAvg = passed > 0 ? Math.round(daily.reduce((s, d) => s + d.amount, 0) / passed) : 0;

  const labels = Array.from({ length: days }, (_, i) => `${i + 1}일`);

  const data: ChartData = {
    labels,
    datasets: [
      {
        type: 'bar' as const,
        label: '일별 지출',
        data: daily.map((x) => x.amount),
        backgroundColor: 'rgba(59,130,246,0.65)',
        borderColor: 'rgba(59,130,246,1)',
        borderWidth: 1,
        borderRadius: 2,
        order: 1,
      },
      {
        type: 'line' as const,
        label: `일평균 (${formatNumber(dailyAvg)}원)`,
        data: Array(days).fill(dailyAvg),
        borderColor: '#F59E0B',
        backgroundColor: 'rgba(245,158,11,0.05)',
        borderWidth: 2,
        borderDash: [5, 3],
        pointRadius: 0,
        pointHoverRadius: 3,
        fill: false,
        tension: 0,
        order: 0,
      },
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
            const i = items[0].dataIndex;
            return `${month} ${i + 1}일`;
          },
          label: (ctx) => {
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
          <h3 className="chart-title">일별 지출 그래프</h3>
          <p className="chart-sub">
            {month} · 오늘 {passed}일차 / 총 {days}일 · 일평균 {formatNumber(dailyAvg)}원
          </p>
        </div>
      </div>
      <div className="chart-wrap">
        <Chart type="bar" data={data as any} options={options as any} />
      </div>
      <div className="chart-foot">
        <span>막대: 그날 지출 금액</span>
        <span>점선: 일평균 (참고)</span>
      </div>
    </div>
  );
}
