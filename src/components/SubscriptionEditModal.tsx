'use client';

import { useState } from 'react';
import { RepeatRule } from '@/lib/types';

interface SubscriptionEditModalProps {
  subscriptionId: string;
  name: string;
  dayOfMonth: number | undefined;
  month: number | undefined;
  period: 'monthly' | 'yearly';
  otherSubscriptions: { id: string; name: string }[];
  transactionCount: number;
  onClose: () => void;
  onSave: (subscriptionId: string, name: string, repeatRule: RepeatRule) => void;
  onMerge: (sourceId: string, targetId: string) => void;
}

export default function SubscriptionEditModal({
  subscriptionId,
  name,
  dayOfMonth,
  month,
  period,
  otherSubscriptions,
  transactionCount,
  onClose,
  onSave,
  onMerge,
}: SubscriptionEditModalProps) {
  const [editedName, setEditedName] = useState(name);
  const [editedDayOfMonth, setEditedDayOfMonth] = useState(dayOfMonth?.toString() || '');
  const [editedPeriod, setEditedPeriod] = useState<'monthly' | 'yearly'>(period);
  const [editedMonth, setEditedMonth] = useState(month ?? 1);
  const [mergeTarget, setMergeTarget] = useState('');

  const handleSave = () => {
    const dayNum = editedDayOfMonth ? Math.min(31, Math.max(1, Number(editedDayOfMonth))) : undefined;
    onSave(subscriptionId, editedName.trim(), {
      period: editedPeriod,
      dayOfMonth: dayNum,
      ...(editedPeriod === 'yearly' ? { month: editedMonth } : {}),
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
          {editedPeriod === 'yearly' && (
            <div className="edit-row">
              <label>결제 월</label>
              <select value={editedMonth} onChange={(e) => setEditedMonth(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>{m}월</option>
                ))}
              </select>
            </div>
          )}
          <div className="edit-helper">
            {editedPeriod === 'monthly' && editedDayOfMonth
              ? `매월 ${editedDayOfMonth}일 · ${transactionCount}건의 거래에 적용`
              : editedPeriod === 'yearly' && editedDayOfMonth
              ? `매년 ${editedMonth}월 ${editedDayOfMonth}일 · ${transactionCount}건의 거래에 적용`
              : `${transactionCount}건의 거래에 적용`}
          </div>
          <div className="edit-helper">금액은 거래 목록에서 결제 건별로 수정할 수 있어요.</div>
          {otherSubscriptions.length > 0 && (
            <div className="edit-row">
              <label>같은 서비스가 따로 잡혔다면 합치기</label>
              <select value={mergeTarget} onChange={(e) => setMergeTarget(e.target.value)}>
                <option value="">합칠 구독 선택</option>
                {otherSubscriptions.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <button
                className="modal-cancel"
                disabled={!mergeTarget}
                onClick={() => { onMerge(subscriptionId, mergeTarget); onClose(); }}
              >
                선택한 구독으로 합치기
              </button>
            </div>
          )}
        </div>
        <div className="modal-footer">
          <button className="modal-cancel" onClick={onClose}>취소</button>
          <button
            className="modal-save"
            onClick={handleSave}
            disabled={!editedName.trim()}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
