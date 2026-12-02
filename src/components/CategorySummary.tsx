'use client';

import type { CategorySummary } from '@/lib/types';
import { formatNumber } from '@/lib/format';

interface CategorySummaryProps {
  month: string;
  summary: CategorySummary[];
  total: number;
}

export default function CategorySummary({ month, summary, total }: CategorySummaryProps) {
  if (summary.length === 0) {
    return (
      <div className="cat-card">
        <h3>카테고리 요약</h3>
        <p className="empty-hint">거래 내역이 있어야 보여요.</p>
      </div>
    );
  }

  return (
    <div className="cat-card">
      <h3 className="cat-title">카테고리 요약 · {month}</h3>
      <p className="cat-sub">총 {formatNumber(total)}원 · {summary.length}개 카테고리</p>

      <div className="cat-list">
        {summary.map((c) => (
          <div key={c.category} className="cat-row">
            <span className="cat-dot" style={{ background: c.color }} />
            <span className="cat-name">{c.category}</span>
            <span className="cat-bar-track">
              <span
                className="cat-bar-fill"
                style={{ width: `${Math.min(100, c.share)}%`, background: c.color }}
              />
            </span>
            <span className="cat-amount">{formatNumber(c.total)}원</span>
            <span className="cat-share">{c.share.toFixed(1)}%</span>
          </div>
        ))}
      </div>

      <div className="cat-foot">
        <span>카테고리가 없는 거래</span>
        {summary.reduce((s, c) => s + c.total, 0) < total && (
          <span className="cat-foot-chip">
            미등록 {formatNumber(total - summary.reduce((s, c) => s + c.total, 0))}원
          </span>
        )}
      </div>
    </div>
  );
}
