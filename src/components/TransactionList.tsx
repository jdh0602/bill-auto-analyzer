'use client';

import { Transaction } from '@/lib/types';
import { formatNumber } from '@/lib/format';

type ActiveTab = 'all' | 'installments' | 'subscriptions' | 'one-time';

interface TransactionListProps {
  month: string;
  transactions: Transaction[];
  activeTab?: ActiveTab;
  onTabChange?: (tab: ActiveTab) => void;
  onDelete?: (id: string) => void;
  onEdit?: (tx: Transaction) => void;
}

const tabs: Array<{ key: ActiveTab; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'one-time', label: '일시불' },
  { key: 'installments', label: '할부' },
  { key: 'subscriptions', label: '구독·정기' },
];

export default function TransactionList({
  month,
  transactions,
  activeTab = 'all',
  onTabChange,
  onDelete,
  onEdit,
}: TransactionListProps) {
  const filtered =
    activeTab === 'all'
      ? transactions
      : transactions.filter((t) =>
          activeTab === 'installments' ? t.type === 'installment' : t.type === 'subscription'
        );

  const sorted = [...filtered].sort((a, b) =>
    a.date.localeCompare(b.date) || a.amount - b.amount
  );

  const total = filtered.reduce((s: number, t: Transaction) => s + t.amount, 0);

  return (
    <div className="tx-card">
      <div className="tx-header">
        <div>
          <h3 className="tx-title">거래 목록</h3>
          <p className="tx-sub">
            {month} · {filtered.length}건 · 총 {formatNumber(total)}원
          </p>
        </div>
        <div className="tx-tabs">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              className={`tx-tab ${activeTab === tab.key ? 'active' : ''}`}
              onClick={() => onTabChange?.(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="empty-state">
          <p>이 달 거래 내역이 없습니다.</p>
          <p className="empty-hint">왼쪽 입력 탭에서 추가해보세요.</p>
        </div>
      ) : (
        <div className="tx-table-wrap">
          <table className="tx-table">
            <thead>
              <tr>
                <th>날짜</th>
                <th>항목</th>
                <th>금액</th>
                <th>유형</th>
                <th>카테고리</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((t) => (
                <tr
                  key={t.id}
                  className={
                    t.type === 'installment' || t.type === 'subscription'
                      ? 'tx-special'
                      : ''
                  }
                  style={{ cursor: 'pointer' }}
                  onClick={() => onEdit?.(t)}
                >
                  <td className="tx-date">{t.date.slice(0, 4)}년 {t.date.slice(5, 7)}월 {t.date.slice(8, 10)}일</td>
                  <td className="tx-desc" title={t.description}>
                    <span className="tx-desc-text">{t.description}</span>
                    {t.note ? <span className="tx-note">{t.note}</span> : null}
                  </td>
                  <td className="tx-amount">{formatNumber(t.amount)}원</td>
                  <td>
                    <span
                      className={`tx-badge ${
                        t.type === 'installment'
                          ? 'tx-badge-installment'
                          : t.type === 'subscription'
                          ? 'tx-badge-subscription'
                          : 'tx-badge-onetime'
                      }`}
                    >
                      {t.type === 'installment'
                        ? '할부'
                        : t.type === 'subscription'
                        ? '구독'
                        : '일시불'}
                    </span>
                  </td>
                  <td className="tx-cat">{t.category}</td>
                  <td className="tx-del">
                    {onDelete ? (
                      <button
                        className="tx-del-btn"
                        onClick={(e) => { e.stopPropagation(); onDelete(t.id); }}
                        title="삭제"
                      >
                        ×
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {filtered.length > 0 && activeTab === 'all' && (
        <div className="tx-foot">
          <span>전체 {formatNumber(total)}원</span>
          {filtered.some((t) => t.type === 'installment') && (
            <span className="tx-foot-chip">할부 포함</span>
          )}
          {filtered.some((t) => t.type === 'subscription') && (
            <span className="tx-foot-chip sub-chip">구독 포함</span>
          )}
        </div>
      )}
    </div>
  );
}
