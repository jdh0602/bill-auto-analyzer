'use client';

import { Doughnut } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  Plugin,
} from 'chart.js';
import ChartDataLabels from 'chartjs-plugin-datalabels';
import type { CategorySummary } from '@/lib/types';
import { formatNumber } from '@/lib/format';

ChartJS.register(ArcElement, Tooltip, Legend, ChartDataLabels as unknown as Plugin);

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

  const totalDisplay = summary.reduce((s, c) => s + c.total, 0);
  const hasUncategorized = totalDisplay < total;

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
              cutout: '45%',
              plugins: {
                legend: {
                  display: false, // 범례 제거 (라벨이 대신함)
                },
                tooltip: {
                  backgroundColor: 'rgba(20,20,20,0.92)',
                  titleFont: { size: 13 },
                  bodyFont: { size: 13 },
                  padding: 12,
                  cornerRadius: 8,
                  callbacks: {
                    label: (ctx) => {
                      const val = ctx.parsed;
                      const pct = ((val / totalDisplay) * 100).toFixed(1);
                      return `${ctx.label}: ${formatNumber(val)}원 (${pct}%)`;
                    },
                  },
                },
                datalabels: {
                  display: function (ctx) {
                    const data = ctx.dataset.data[ctx.dataIndex];
                    if (data == null) return false;
                    const d = data as number;
                    return d / totalDisplay > 0.04;
                  },
                  color: '#ffffff',
                  font: {
                    weight: 'bold' as const,
                    size: 12,
                  },
                  formatter: (value, ctx) => {
                    const labels = ctx.chart.data.labels;
                    const label = labels ? labels[ctx.dataIndex] : '';
                    const pct = ((value / totalDisplay) * 100).toFixed(1);
                    return `${label}\n${pct}%`;
                  },
                  anchor: 'center' as const,
                  align: 'center' as const,
                  offset: 0,
                  textAlign: 'center' as const,
                },
              },
              animation: {
                animateRotate: true,
                animateScale: true,
              },
            }}
          />
        </div>
        <div className="cat-pie-details">
          <div className="cat-pie-stat">
            <span className="cat-pie-stat-label">최대</span>
            <span className="cat-pie-stat-name">{summary[0]!.category}</span>
            <span className="cat-pie-stat-amount">{formatNumber(summary[0]!.total)}원</span>
            <span className="cat-pie-stat-share">{summary[0]!.share.toFixed(1)}%</span>
          </div>
          <div className="cat-pie-stat">
            <span className="cat-pie-stat-label">최소</span>
            <span className="cat-pie-stat-name">{summary[summary.length - 1]!.category}</span>
            <span className="cat-pie-stat-amount">{formatNumber(summary[summary.length - 1]!.total)}원</span>
            <span className="cat-pie-stat-share">{summary[summary.length - 1]!.share.toFixed(1)}%</span>
          </div>
          <div className="cat-pie-stat cat-pie-stat-divider">
            <span className="cat-pie-stat-label">평균</span>
            <span className="cat-pie-stat-amount">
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
