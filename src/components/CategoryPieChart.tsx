'use client';

import { Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js';
import type { CategorySummary } from '@/lib/types';
import { formatNumber } from '@/lib/format';

ChartJS.register(ArcElement, Tooltip, Legend);

interface CategoryPieChartProps {
  month: string;
  summary: CategorySummary[];
  total: number;
}

export default function CategoryPieChart({ month, summary, total }: CategoryPieChartProps) {
  if (summary.length === 0) {
    return (
      <div className="cat-card">
        <h3 className="cat-title">카테고리 요약 · {month}</h3>
        <p className="cat-sub">총 {formatNumber(total)}원 · 거래 내역이 있어야 보여요.</p>
      </div>
    );
  }

  const chartData = {
    labels: summary.map((c) => c.category),
    datasets: [
      {
        data: summary.map((c) => c.total),
        backgroundColor: summary.map((c) => c.color),
        borderColor: '#ffffff',
        borderWidth: 2,
        hoverBorderColor: '#ffffff',
        hoverBorderWidth: 3,
      },
    ],
  };

  const totalDisplay = summary.reduce((s, c) => s + c.total, 0);
  const hasUncategorized = totalDisplay < total;

  return (
    <div className="cat-card">
      <h3 className="cat-title">카테고리 요약 · {month}</h3>
      <p className="cat-sub">총 {formatNumber(total)}원 · {summary.length}개 카테고리</p>

      <div className="cat-pie-wrap">
        <div className="cat-pie-chart">
          <Doughnut
            data={chartData}
            options={{
              responsive: true,
              maintainAspectRatio: true,
              cutout: '62%',
              plugins: {
                legend: {
                  position: 'bottom' as const,
                  labels: {
                    padding: 14,
                    usePointStyle: true,
                    pointStyle: 'circle',
                    font: { size: 12 },
                    color: '#3f3f46',
                  },
                },
                tooltip: {
                  backgroundColor: 'rgba(20,20,20,0.92)',
                  titleFont: { size: 12 },
                  bodyFont: { size: 12 },
                  padding: 10,
                  cornerRadius: 6,
                  callbacks: {
                    label: (ctx) => {
                      const val = ctx.parsed;
                      const pct = ((val / totalDisplay) * 100).toFixed(1);
                      return `${ctx.label}: ${formatNumber(val)}원 (${pct}%)`;
                    },
                  },
                },
              },
              animation: {
                animateRotate: true,
                animateScale: true,
              },
            }}
          />
        </div>
        <div className="cat-pie-stats">
          <div className="cat-pie-stat">
            <span className="cat-pie-stat-label">최대</span>
            <span className="cat-pie-stat-value">
              {summary[0].category}
            </span>
            <span className="cat-pie-stat-amount">{formatNumber(summary[0].total)}원</span>
          </div>
          <div className="cat-pie-stat">
            <span className="cat-pie-stat-label">최소</span>
            <span className="cat-pie-stat-value">
              {summary[summary.length - 1].category}
            </span>
            <span className="cat-pie-stat-amount">{formatNumber(summary[summary.length - 1].total)}원</span>
          </div>
          <div className="cat-pie-stat">
            <span className="cat-pie-stat-label">평균</span>
            <span className="cat-pie-stat-value">
              {formatNumber(Math.round(totalDisplay / summary.length))}원
            </span>
          </div>
        </div>
      </div>

      {hasUncategorized && (
        <div className="cat-pie-uncat">
          <span>카테고리 미등록</span>
          <span className="cat-pie-uncat-amount">
            {formatNumber(total - totalDisplay)}원
          </span>
        </div>
      )}

      <div className="cat-pie-list">
        {summary.map((c) => (
          <div key={c.category} className="cat-pie-row">
            <span className="cat-pie-dot" style={{ background: c.color }} />
            <span className="cat-pie-name">{c.category}</span>
            <span className="cat-pie-amount">{formatNumber(c.total)}원</span>
            <span className="cat-pie-share">{c.share.toFixed(1)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
