'use client';

import { Transaction } from '@/lib/types';
import { SubscriptionGroup } from '@/lib/subscriptions';
import { formatNumber } from '@/lib/format';
import {
  SubscriptionCandidate,
  CancellationSuspect,
  SubscriptionInsightsData,
  computeSubscriptionInsights,
} from '@/lib/subscriptionInsights';
import { updateCategory } from '@/lib/db';

interface SubscriptionInsightsProps {
  month: string;
  transactions: Transaction[];
  groups: SubscriptionGroup[];
  onConvertToSubscription: (txs: Transaction[]) => void;
  today: Date;
}

export default function SubscriptionInsightsCard({
  transactions,
  groups,
  onConvertToSubscription,
  today,
}: SubscriptionInsightsProps) {
  const insights = computeSubscriptionInsights(transactions, groups, today);

  if (!insights.hasAnyAlert) return null;

  return (
    <div className="insights-card">
      {/* 구독 후보 */}
      {insights.candidates.length > 0 && (
        <div className="insight-section">
          <h4 className="insight-title">
            <span className="insight-badge insight-badge-warning">{insights.candidates.length}</span>
            구독으로 보이는 항목
          </h4>
          <div className="insight-list">
            {insights.candidates.map((c) => (
              <div key={c.name} className="insight-item insight-candidate">
                <div className="insight-content">
                  <span className="insight-name">{c.name}</span>
                  <span className="insight-meta">
                    {c.monthCount}개월 연속 · 평균 {formatNumber(c.avgAmount)}원
                    · 결제일 변동 {c.dayVariance}일
                  </span>
                </div>
                <button
                  className="insight-action convert-btn"
                  onClick={() => onConvertToSubscription(c.transactions)}
                >
                  구독으로 변경
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 해지 의심 */}
      {insights.cancellationSuspects.length > 0 && (
        <div className="insight-section">
          <h4 className="insight-title">
            <span className="insight-badge insight-badge-danger">{insights.cancellationSuspects.length}</span>
            해지했나요?
          </h4>
          <div className="insight-list">
            {insights.cancellationSuspects.map((s) => (
              <div key={s.subscriptionId} className="insight-item insight-cancel">
                <div className="insight-content">
                  <span className="insight-name">{s.name}</span>
                  <span className="insight-meta">
                    마지막 결제 {s.lastPaymentDate.slice(5)} · 
                    {s.expectedPaymentDate ? `예정 ${s.expectedPaymentDate.slice(5)}에서 ${s.daysPastExpected}일 지남` : '예정일 계산 불가'}
                    · {s.monthsSinceLastPayment}개월 미납
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
