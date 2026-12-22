'use client';

import { Transaction } from '@/lib/types';
import { formatNumber } from '@/lib/format';
import { useMemo } from 'react';

type ActiveTab = 'all' | 'installments' | 'subscriptions' | 'one-time';

interface TransactionListProps {
  month: string;
  transactions: Transaction[];
  subscriptionNames?: Map<string, string>;
  activeTab?: ActiveTab;
  onTabChange?: (tab: ActiveTab) => void;
  onDelete?: (id: string) => void;
  onEdit?: (tx: Transaction) => void;
  selectedCategories?: string[];
  onCategoryFilter?: (categories: string[]) => void;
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
  subscriptionNames,
  activeTab = 'all',
  onTabChange,
  onDelete,
  onEdit,
  selectedCategories = [],
  onCategoryFilter,
}: TransactionListProps) {
  // 고유 카테고리 목록 (거래 데이터에서 추출)
  const categories = useMemo(() => {
    const catSet = new Set<string>();
    transactions.forEach((t) => catSet.add(t.category));
    return Array.from(catSet).sort();
  }, [transactions]);

  const toggleCategory = (cat: string) => {
    const next = selectedCategories.includes(cat)
      ? selectedCategories.filter((c: string) => c !== cat)
      : [...selectedCategories, cat];
    if (onCategoryFilter) onCategoryFilter(next);
  };

  const toggleAll = () => {
    const allSelected = selectedCategories.length === categories.length;
    if (allSelected) {
      if (onCategoryFilter) onCategoryFilter([]);
    } else {
      if (onCategoryFilter) onCategoryFilter(categories);
    }
  };

  // 탭 필터 적용
  const tabFiltered =
    activeTab === 'all'
      ? transactions
      : transactions.filter((t) =>
          activeTab === 'installments'
            ? t.type === 'installment'
            : activeTab === 'subscriptions'
            ? t.type === 'subscription'
            : t.type === 'one-time'
        );

  // 카테고리 필터 적용
  const filtered =
    selectedCategories.length === 0
      ? tabFiltered
      : tabFiltered.filter((t) => selectedCategories.includes(t.category));

  const sorted = [...filtered].sort((a, b) =>
    a.date.localeCompare(b.date) || a.amount - b.amount
  );

  const total = filtered.reduce((s: number, t: Transaction) => s + t.amount, 0);

  const allSelected = selectedCategories.length === categories.length;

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
        {/* 카테고리 필터 체크박스 */}
        {categories.length > 0 && (
          <div className="cat-filter">
            <label className="cat-filter-label">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                title="전체 선택/해제"
              />
              전체
            </label>
            <div className="cat-filter-chips">
              {categories.map((cat) => (
                <label key={cat} className="cat-filter-chip">
                  <input
                    type="checkbox"
                    checked={selectedCategories.includes(cat)}
                    onChange={() => toggleCategory(cat)}
                  />
                  {cat}
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      {sorted.length === 0 ? (
        <div className="empty-state">
          <p>이 달 거래 내역이 없습니다.</p>
          <p className="empty-hint">왼쪽 입력 탭에서 추가해보세요.</p>
        </div>
      ) : (
        <div className="tx-list-wrap">
          <div className="tx-list-scroll">
            {sorted.map((t) => (
              <div
                key={t.id}
                className={
                  t.type === 'installment' || t.type === 'subscription'
                    ? 'tx-item tx-special'
                    : 'tx-item'
                }
                style={{ cursor: 'pointer' }}
                onClick={() => onEdit?.(t)}
              >
                <div className="tx-item-d">{t.date.slice(5)}</div>
                <div className="tx-item-desc" title={t.description}>
                  <span className="tx-item-text">{(t.subscriptionId && subscriptionNames?.get(t.subscriptionId)) || t.description}</span>
                  {t.note ? <span className="tx-item-note">· {t.note}</span> : null}
                </div>
                <div className="tx-item-amount">{formatNumber(t.amount)}원</div>
                <div className="tx-item-type">
                  <span
                    className={
                      t.type === 'installment'
                        ? 'tx-badge tx-badge-installment'
                        : t.type === 'subscription'
                        ? 'tx-badge tx-badge-subscription'
                        : 'tx-badge tx-badge-onetime'
                    }
                  >
                    {t.type === 'installment'
                      ? '할부'
                      : t.type === 'subscription'
                      ? '구독'
                      : '일시불'}
                  </span>
                </div>
                <div className="tx-item-cat">{t.category}</div>
                <div className="tx-item-del">
                  {onDelete ? (
                    <button
                      className="tx-del-btn"
                      onClick={(e) => { e.stopPropagation(); onDelete(t.id); }}
                      title="삭제"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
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
