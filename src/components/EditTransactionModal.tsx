'use client';

import { useState } from 'react';
import { Transaction, TransactionType } from '@/lib/types';
import { formatNumber } from '@/lib/format';
import { setClassificationMemory } from '@/lib/db';

interface EditTransactionModalProps {
  tx: Transaction | null;
  onClose: () => void;
  onSave: (tx: Transaction) => void;
}

const CATEGORIES = [
  '식비',
  '배달',
  '패스트푸드',
  '카페',
  '편의점',
  '구독',
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

export default function EditTransactionModal({ tx, onClose, onSave }: EditTransactionModalProps) {
  const [date, setDate] = useState(tx?.date || '');
  const [description, setDescription] = useState(tx?.description || '');
  const [amount, setAmount] = useState(tx?.amount?.toString() || '');
  const [category, setCategory] = useState(tx?.category || '식비');
  const [note, setNote] = useState(tx?.note || '');
  const [type, setType] = useState<TransactionType>(tx?.type || 'one-time');

  if (!tx) return null;

  const handleSave = async () => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return;
    const updatedTx = {
      ...tx,
      date,
      description,
      amount: amt,
      category,
      note: note.trim() || undefined,
      type,
    };
    onSave(updatedTx);
    // 분류 메모리 저장
    await setClassificationMemory(description, category, type);
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>거래 수정</h3>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        <div className="modal-body">
          <div className="edit-row">
            <label>날짜</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
          <div className="edit-row">
            <label>항목</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="예: 배민 치킨"
            />
          </div>
          <div className="edit-row">
            <label>금액 (원)</label>
            <input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
          </div>
          <div className="edit-row">
            <label>카테고리</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="edit-row">
            <label>유형</label>
            <select value={type} onChange={(e) => setType(e.target.value as TransactionType)}>
              <option value="one-time">일시불</option>
              <option value="installment">할부</option>
              <option value="subscription">구독·정기</option>
            </select>
          </div>
          <div className="edit-row">
            <label>메모 (선택)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="해외결제, 일시불 등 메모"
            />
          </div>
        </div>
        <div className="modal-footer">
          <button className="modal-cancel" onClick={onClose}>취소</button>
          <button
            className="modal-save"
            onClick={handleSave}
            disabled={!date || !description || Number(amount) <= 0}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
