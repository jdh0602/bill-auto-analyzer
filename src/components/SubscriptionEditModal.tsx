'use client';

import { useState } from 'react';
import { Transaction } from '@/lib/types';
import { formatNumber } from '@/lib/format';

interface SubscriptionEditModalProps {
  subscriptionId: string;
  name: string;
  dayOfMonth: number | undefined;
  period: 'monthly' | 'yearly';
  amount: number;
  transactionCount: number;
  onClose: () => void;
  onSave: (data: { subscriptionId: string; name: string; dayOfMonth: number | undefined; period: 'monthly' | 'yearly'; amount: number }) => void;
}

export default function SubscriptionEditModal({
  subscriptionId,
  name,
  dayOfMonth,
  period,
  amount,
  transactionCount,
  onClose,
  onSave,
}: SubscriptionEditModalProps) {
  const [editedName, setEditedName] = useState(name);
  const [editedDayOfMonth, setEditedDayOfMonth] = useState(dayOfMonth?.toString() || '');
  const [editedPeriod, setEditedPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const [editedAmount, setEditedAmount] = useState(amount.toString());

  const handleSave = () => {
    const dayNum = editedDayOfMonth ? Math.min(31, Math.max(1, Number(editedDayOfMonth))) : undefined;
    onSave({
      subscriptionId,
      name: editedName,
      dayOfMonth: dayNum,
      period: editedPeriod,
      amount: Number(editedAmount) || 0,
    });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>구독 수정</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="edit-row">
            <label>서비스명</label>
            <input
              type="text"
              value={editedName}
              onChange={(e) => setEditedName(e.target.value)}
              placeholder="예: YouTube"
            />
          </div>
          <div className="edit-row">
            <label>금액 (원)</label>
            <input
              type="number"
              min="1"
              value={editedAmount}
              onChange={(e) => setEditedAmount(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="edit-row">
            <label>결제일 (매월/매년 N일)</label>
            <input
              type="number"
              min="1"
              max="31"
              value={editedDayOfMonth}
              onChange={(e) => setEditedDayOfMonth(e.target.value)}
              placeholder="1~31"
            />
          </div>
          <div className="edit-row">
            <label>납부 주기</label>
            <select value={editedPeriod} onChange={(e) => setEditedPeriod(e.target.value as 'monthly' | 'yearly')}>
              <option value="monthly">월간</option>
              <option value="yearly">연간</option>
            </select>
          </div>
          <div className="edit-helper">
            {editedPeriod === 'monthly' && editedDayOfMonth
              ? `매월 ${editedDayOfMonth}일 · ${transactionCount}건의 거래에 적용`
              : editedPeriod === 'yearly' && editedDayOfMonth
              ? `매년 ${editedDayOfMonth}일 · ${transactionCount}건의 거래에 적용`
              : `${transactionCount}건의 거래에 적용`}
          </div>
        </div>
        <div className="modal-footer">
          <button className="modal-cancel" onClick={onClose}>취소</button>
          <button
            className="modal-save"
            onClick={handleSave}
            disabled={!editedName || Number(editedAmount) <= 0}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
