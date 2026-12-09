'use client';

import { Transaction } from '@/lib/types';
import { formatNumber } from '@/lib/format';
import { useState, useMemo } from 'react';

type ActiveTab = 'all' | 'installments' | 'subscriptions' | 'one-time';

interface TransactionListProps {
  month: string;
  transactions: Transaction[];
  activeTab?: ActiveTab;
  onTabChange?: (tab: ActiveTab) => void;
  onDelete?: (id: string) => void;
  onEdit?: (tx: Transaction) => void;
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
  activeTab = 'all',
  onTabChange,
  onDelete,
  onEdit,
  onCategoryFilter,
}: TransactionListProps) {
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // 고유 카테고리 목록 (거래 데이터에서 추출)
  const categories = useMemo(() => {
    const catSet = new Set<string>();
    transactions.forEach((t) => catSet.add(t.category));
    return Array.from(catSet).sort();
  }, [transactions]);

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) => {
      const next = prev.includes(cat) ? prev.filter((c: string) => c !== cat) : [...prev, cat];
      if (onCategoryFilter) onCategoryFilter(next);
      return next;
    });
  };

  // 탭 필터 + 카테고리 필터 적용
  const filtered =
    activeTab === 'all'
      ? transactions
      : transactions.filter((t) =>
          activeTab === 'installments' ? t.type === 'installment' : t.type === 'subscription'
        );

  const categoryFiltered =
    selectedCategories.length === 0
      ? filtered
      : filtered.filter((t) => selectedCategories.includes(t.category));

  const sorted = [...categoryFiltered].sort((a, b) =>
    a.date.localeCompare(b.date) || a.amount - b.amount
  );

  const total = categoryFiltered.reduce((s: number, t: Transaction) => s + t.amount, 0);

  const allSelected = selectedCategories.length === categories.length;
  const toggleAll = () => {
    if (allSelected) {
      setSelectedCategories([]);
      if (onCategoryFilter) onCategoryFilter([]);
    } else {
      setSelectedCategories(categories);
      if (onCategoryFilter) onCategoryFilter(categories);
    }
  };

  return (
    <div className="tx-card">
      <div className="tx-header">
        <div>
          <h3 className="tx-title">거래 목록</h3>
          <p className="tx-sub">
            {month} · {categoryFiltered.length}건 · 총 {formatNumber(total)}원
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
