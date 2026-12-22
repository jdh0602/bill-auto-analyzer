'use client';

import { RepeatRule, Subscription, Transaction } from '@/lib/types';
import { formatNumber, formatMonth } from '@/lib/format';
import {
  computeSubscriptionSummary,
  SubscriptionGroup,
  getUpcomingPayments,
  enrichWithNextPayment,
  UpcomingPayment,
} from '@/lib/subscriptions';
import SubscriptionEditModal from './SubscriptionEditModal';

interface SubscriptionListProps {
  month: string;
  transactions: Transaction[];
  subscriptions: Subscription[];
  today: Date;
  enrichedSubs?: (SubscriptionGroup & { nextPayment: { date: string; daysRemaining: number } | null })[];
  upcomingPayments?: UpcomingPayment[];
  priceChanges?: { name: string; previousAmount: number; currentAmount: number; changeRate: number; previousDate: string; currentDate: string }[];
  onEditSubscription?: (sub: SubscriptionGroup) => void;
  onSaveSubscription: (subscriptionId: string, name: string, repeatRule: RepeatRule) => void;
  onMergeSubscription: (sourceId: string, targetId: string) => void;
  editingSub?: SubscriptionGroup | null;
  onEditSubscriptionClose?: () => void;
}

export default function SubscriptionList({
  month,
  transactions,
  subscriptions,
  today,
  enrichedSubs,
  upcomingPayments,
  priceChanges,
  onEditSubscription,
  onSaveSubscription,
  onMergeSubscription,
  editingSub,
  onEditSubscriptionClose,
}: SubscriptionListProps) {
  const summary = computeSubscriptionSummary(transactions, subscriptions);
  const { monthlyTotal, annualTotal, count, groups } = summary;
  const subsWithNextPayment = enrichedSubs ?? enrichWithNextPayment(groups, today);
  const upcoming = upcomingPayments ?? getUpcomingPayments(groups, today);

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
          <span className="sub-summary-label">실제 납부 합계 (연간)</span>
          <span className="sub-summary-value sub-annual">{formatNumber(annualTotal)}원</span>
          <span className="sub-summary-note">월 환산 {formatNumber(monthlyTotal)}원 × 12개월</span>
        </div>
      </div>

      {/* 구독 목록 */}
      <div className="sub-list">
        {subsWithNextPayment.map((sub) => (
          <div key={sub.subscriptionId} className="sub-item">
            <div className="sub-item-main">
              <div className="sub-item-name">
                <span className="sub-item-label">서비스</span>
                <span className="sub-item-value">{sub.name}</span>
              </div>
              <div className="sub-item-amounts">
                <div className="sub-amount-row">
                  <span className="sub-amount-label">월 환산</span>
                  <span className="sub-amount-value">{formatNumber(sub.monthlyEquivalent)}원</span>
                  {sub.period === 'yearly' && (
                    <span className="sub-amount-annual">(연 {formatNumber(sub.amount)}원)</span>
                  )}
                </div>
                <div className="sub-amount-row sub-amount-total">
                  <span className="sub-amount-label">누적</span>
                  <span className="sub-amount-value sub-total">{formatNumber(sub.totalSpent)}원</span>
                </div>
              </div>
              <button
                className="sub-edit-btn"
                onClick={() => onEditSubscription?.(sub)}
                title="구독 수정"
              >
                수정
              </button>
            </div>
            <div className="sub-item-meta">
              <span className="sub-meta-item">
                <span className="sub-meta-label">결제일</span>
                <span className="sub-meta-value">
                  {sub.dayOfMonth != null ? `${sub.dayOfMonth}일` : '미지정'}
                </span>
              </span>
              <span className="sub-meta-item">
                <span className="sub-meta-label">첫 결제</span>
                <span className="sub-meta-value">{formatMonth(sub.firstPaymentMonth)}</span>
              </span>
              <span className="sub-meta-item">
                <span className="sub-meta-label">거래</span>
                <span className="sub-meta-value">{sub.transactionCount}건</span>
              </span>
              {sub.nextPayment && (
                <span className="sub-meta-item sub-meta-next">
                  <span className="sub-meta-label">다음 결제</span>
                  <span className="sub-meta-value">
                    {sub.nextPayment.date.slice(5)} ({sub.nextPayment.daysRemaining}일 후)
                  </span>
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 가격 변동 알림 */}
      {priceChanges && priceChanges.length > 0 && (
        <div className="sub-price-change">
          <h4 className="sub-price-change-title">가격 변동 알림</h4>
          <div className="sub-price-change-list">
            {priceChanges.map((p) => (
              <div key={p.name} className="sub-price-item">
                <span className="sub-price-name">{p.name}</span>
                <span className="sub-price-change-amount">
                  {formatNumber(p.previousAmount)}원 → {formatNumber(p.currentAmount)}원
                </span>
                <span className={`sub-price-change-pct ${p.changeRate > 0 ? 'up' : 'down'}`}>
                  {p.changeRate > 0 ? '+' : ''}{Math.round(p.changeRate * 100)}%
                </span>
                <span className="sub-price-change-date">
                  {p.previousDate.slice(5)} → {p.currentDate.slice(5)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 다가오는 결제 목록 */}
      {count > 0 && (
        <div className="sub-upcoming">
          <h4 className="sub-upcoming-title">다가오는 결제</h4>
          {upcoming.length === 0 ? (
            <p className="sub-upcoming-empty">이번 달 결제 예정인 구독이 없습니다.</p>
          ) : (
            <div className="sub-upcoming-list">
              {upcoming.slice(0, 5).map((up) => (
                <div key={up.nextDate + up.name} className={`sub-upcoming-item${up.isUrgent ? ' urgent' : ''}`}>
                  <span className="sub-upcoming-days">{up.daysRemaining}일 후</span>
                  <span className="sub-upcoming-name">{up.name}</span>
                  <span className="sub-upcoming-amount">
                    {formatNumber(up.monthlyEquivalent)}원
                    {up.isAnnual && ` (연 ${formatNumber(up.amount)}원)`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 구독 수정 모달 */}
      {editingSub && (
        <SubscriptionEditModal
          subscriptionId={editingSub.subscriptionId}
          name={editingSub.name}
          dayOfMonth={editingSub.dayOfMonth}
          period={editingSub.period === 'yearly' ? 'yearly' : 'monthly'}
          month={editingSub.month ?? Number(editingSub.lastTransactionDate.slice(5, 7))}
          otherSubscriptions={groups
            .filter((g) => g.subscriptionId !== editingSub.subscriptionId)
            .map((g) => ({ id: g.subscriptionId, name: g.name }))}
          transactionCount={editingSub.transactionCount}
          onClose={onEditSubscriptionClose || (() => {})}
          onSave={onSaveSubscription}
          onMerge={onMergeSubscription}
        />
      )}
    </div>
  );
}
