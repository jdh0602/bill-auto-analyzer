'use client';

import type { MonthProjection, ProjectionMode } from '@/lib/types';
import { formatMonth, formatNumber, deltaText } from '@/lib/format';

function prevMonthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1, 1);
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 7);
}

interface MonthProjectionProps {
  projection: MonthProjection;
  prevTotal?: number | null;
  mode: ProjectionMode;
  onModeChange?: (mode: ProjectionMode) => void;
  month: string;
}

export default function MonthProjection({
  projection,
  prevTotal,
  mode,
  onModeChange,
  month,
}: MonthProjectionProps) {
  const hasInstallSub =
    projection.breakdown.installments + projection.breakdown.subscriptions > 0;

  return (
    <div className="proj-card">
      <div className="proj-header">
        <h3 className="proj-title">월말 예상 총지출 · {formatMonth(month)}</h3>
        <div className="mode-pills">
          <button
            className={`proj-pill ${mode === 'daily-average' ? 'active' : ''}`}
            onClick={() => onModeChange?.(('daily-average') as ProjectionMode)}
          >
            일평균 방식
          </button>
          <button
            className={`proj-pill ${mode === 'latest-month' ? 'active' : ''}`}
            onClick={() => onModeChange?.(('latest-month') as ProjectionMode)}
          >
            지난달 기준
          </button>
          <button
            className={`proj-pill ${mode === 'zero' ? 'active' : ''}`}
            onClick={() => onModeChange?.(('zero') as ProjectionMode)}
          >
            변동 0원
          </button>
        </div>
      </div>

      <div className="proj-big">
        <span className="proj-big-label">월말 예상 총지출</span>
        <span className="proj-big-num">{formatNumber(projection.total)}원</span>
      </div>

      <div className="proj-breakdown">
        <div className="proj-break-row">
          <span className="proj-break-label">확정 지출</span>
          <span className="proj-break-num">{formatNumber(projection.breakdown.confirmed)}원</span>
        </div>
        {projection.breakdown.installments > 0 && (
          <div className="proj-break-row">
            <span className="proj-break-label proj-break-installment">남은 할부 예정</span>
            <span className="proj-break-num">
              {formatNumber(projection.breakdown.installments)}원
            </span>
          </div>
        )}
        {projection.breakdown.subscriptions > 0 && (
          <div className="proj-break-row">
            <span className="proj-break-label proj-break-sub">남은 구독 예정</span>
            <span className="proj-break-num">
              {formatNumber(projection.breakdown.subscriptions)}원
            </span>
          </div>
        )}
        {projection.breakdown.variable > 0 && (
          <div className="proj-break-row">
            <span className="proj-break-label proj-break-var">변동지출 예상</span>
            <span className="proj-break-num">
              {formatNumber(projection.breakdown.variable)}원
            </span>
          </div>
        )}
      </div>

      {prevTotal != null && prevTotal > 0 && (
        <div className="proj-compare">
          <span className="proj-compare-label">
            지난달 {formatMonth(prevMonthLabel(month))} 총지출
          </span>
          <span className="proj-compare-num">{formatNumber(prevTotal)}원</span>
          <span
            className={`proj-compare-delta ${
              prevTotal > projection.total ? 'good' : 'bad'
            }`}
          >
            {deltaText(projection.total, prevTotal)}
          </span>
        </div>
      )}

      <div className="proj-note">
        <span>
          {mode === 'daily-average'
            ? '오늘까지 일평균 지출을 남은 일수에 적용'
            : mode === 'latest-month'
            ? ' 지난달 일평균을 남은 일수에 적용'
            : '변동지출은 0원으로 가정'}
        </span>
        {hasInstallSub && (
          <span className="proj-warn">할부·구독이 있어 월말 예상이 확정됩니다.</span>
        )}
      </div>
    </div>
  );
}
