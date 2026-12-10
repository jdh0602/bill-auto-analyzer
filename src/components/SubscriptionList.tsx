'use client';

import { Transaction } from '@/lib/types';
import { formatNumber, formatMonth } from '@/lib/format';
import { computeSubscriptionSummary, SubscriptionGroup } from '@/lib/subscriptions';

interface SubscriptionListProps {
  month: string;
  transactions: Transaction[];
}

export default function SubscriptionList({ month, transactions }: SubscriptionListProps) {
  const summary = computeSubscriptionSummary(transactions);
  const { monthlyTotal, annualTotal, count, groups } = summary;

  if (count === 0) {
    return (
      <div className="sub-card">
        <div className="sub-header">
          <h3 className="sub-title">내 구독</h3>
          <p className="sub-sub">{count}개 구독 서비스</p>
        </div>
        <div className="sub-empty">
          <p>등록된 구독이 없습니다.</p>
          <p className="sub-hint">구독 유형 거래를 추가하면 여기에 표시됩니다.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="sub-card">
      <div className="sub-header">
        <h3 className="sub-title">내 구독</h3>
        <p className="sub-sub">{count}개 구독 서비스</p>
      </div>

      {/* 합계 표시 */}
      <div className="sub-summary">
        <div className="sub-summary-item">
          <span className="sub-summary-label">월 구독 합계</span>
          <span className="sub-summary-value">{formatNumber(monthlyTotal)}원</span>
        </div>
        <div className="sub-summary-item">
          <span className="sub-summary-label">연간 환산</span>
          <span className="sub-summary-value sub-annual">{formatNumber(annualTotal)}원</span>
          <span className="sub-summary-note">({formatNumber(monthlyTotal)}원 × 12개월)</span>
        </div>
      </div>

      {/* 구독 목록 */}
      <div className="sub-list">
        {groups.map((group) => (
          <div key={group.subscriptionId} className="sub-item">
            <div className="sub-item-header">
              <div className="sub-item-name">
                <span className="sub-item-label">서비스</span>
                <span className="sub-item-value">{group.name}</span>
              </div>
              <div className="sub-item-amounts">
                <div className="sub-amount-row">
                  <span className="sub-amount-label">월 납부</span>
                  <span className="sub-amount-value">{formatNumber(group.monthlyAmount)}원</span>
                </div>
                <div className="sub-amount-row">
                  <span className="sub-amount-label">누적</span>
                  <span className="sub-amount-value sub-total">{formatNumber(group.totalSpent)}원</span>
                </div>
              </div>
            </div>
            <div className="sub-item-details">
              <span className="sub-detail">
                결제일: {group.dayOfMonth != null ? `${group.dayOfMonth}일` : '미지정'}
              </span>
              <span className="sub-detail">
                첫 결제: {formatMonth(group.firstPaymentMonth)}
              </span>
              <span className="sub-detail">
                거래 {group.transactionCount}건 (최근 {group.lastTransactionDate.slice(5)})
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
