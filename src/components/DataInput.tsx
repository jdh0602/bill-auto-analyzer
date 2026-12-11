'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Transaction } from '@/lib/types';
import { parseTextInput } from '@/lib/parse';
import { classifyTransaction, classifyTransactions } from '@/lib/ai';

type InputTab = 'one-time' | 'installment' | 'subscription';

interface DataInputProps {
  currentMonth: string;
  categories: Record<string, string>;
  onAdd: (txs: Transaction[]) => void;
  onPaste: (txs: Transaction[]) => void;
  onFile: (txs: Transaction[]) => void;
}

const DEFAULT_CATEGORIES = [
  '식비',
  '배달',
  '패스트푸드',
  '카페',
  '편의점',  // 편의점 추가
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function DataInput({ currentMonth, categories, onAdd, onPaste, onFile }: DataInputProps) {
  const [tab, setTab] = useState<InputTab>('one-time');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayStr());
  const [category, setCategory] = useState('식비');
  const [note, setNote] = useState('');
  const [installMonths, setInstallMonths] = useState('3');
  const [installTotal, setInstallTotal] = useState('');
  const [subDay, setSubDay] = useState('15');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(false);
  const [aiProgress, setAiProgress] = useState<{ done: number; total: number; parsing?: boolean } | null>(null);
  const descRef = useRef('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 항목 입력 시 AI 자동 분류 (디바운스 500ms)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!desc.trim() || tab === 'installment' || tab === 'subscription') return;

    debounceRef.current = setTimeout(async () => {
      setAiLoading(true);
      setAiError(false);
      try {
        const result = await classifyTransaction(desc.trim(), Number(amount) || 0, date);
        if (result.category !== category) {
          setCategory(result.category);
          // 유형이 subscription이면 tabs에서도 반영
          if (result.type === 'subscription') {
            setTab('subscription');
          }
        }
      } catch {
        setAiError(true);
      } finally {
        setAiLoading(false);
      }
    }, 500);
  }, [desc, amount, date, tab]);

  const handleAdd = useCallback(() => {
    const amt = Number(amount);
    if (!amt || amt <= 0) return;
    const dt = date || todayStr();
    const noteVal = note.trim() || undefined;
    const descVal = desc.trim() || '항목 없음';
    const txs: Transaction[] = [];

    if (tab === 'one-time') {
      txs.push({
        id: crypto.randomUUID(),
        date: dt,
        description: descVal,
        amount: amt,
        category,
        type: 'one-time',
        note: noteVal,
      });
    } else if (tab === 'installment') {
      const total = Number(installTotal) || amt;
      const months = Number(installMonths) || 1;
      if (months < 1) return;
      const monthly = Math.round(total / months);
      txs.push({
        id: crypto.randomUUID(),
        date: dt,
        description: descVal,
        amount: monthly,
        category,
        type: 'installment',
        installmentMonths: months,
        installmentTotal: total,
        installmentPaid: monthly,
        installmentInstallNo: 1,
        note: noteVal,
      });
    } else {
      const dayNum = Math.min(31, Math.max(1, Number(subDay) || 15));
      const [y, m] = dt.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const actualDay = Math.min(dayNum, lastDay);
      txs.push({
        id: crypto.randomUUID(),
        date: dt,
        description: descVal,
        amount: amt,
        category,
        type: 'subscription',
        subscriptionId: crypto.randomUUID(),
        repeatRule: { period: 'monthly', dayOfMonth: actualDay },
        note: noteVal,
      });
    }

    onAdd(txs);
    setDesc('');
    setAmount('');
    setNote('');
    setInstallTotal('');
  }, [tab, desc, amount, date, category, note, installMonths, installTotal, subDay, onAdd]);

  const handlePaste = useCallback(async () => {
    const el = document.getElementById('paste-area') as HTMLTextAreaElement | null;
    const text = el?.value ?? '';
    console.log('[DataInput] handlePaste 호출, 텍스트 길이:', text.length);
    if (!text.trim()) {
      console.log('[DataInput] handlePaste: 텍스트 없음');
      return;
    }
    const { transactions, errors } = parseTextInput(text);
    console.log('[DataInput] handlePaste: 파싱 결과, 거래 수:', transactions.length, '에러:', errors);
    if (transactions.length === 0) {
      alert(errors.join('\n') || '읽을 수 있는 거래가 없습니다.');
      return;
    }
    // 붙여넣기 거래도 AI로 분류 (병렬)
    console.log('[DataInput] handlePaste: AI 분류 시작, 거래[0].description:', transactions[0]?.description);
    if (transactions.length > 0 && transactions[0].description) {
      setAiLoading(true);
      setAiProgress({ done: 0, total: transactions.filter(t => t.description).length });
      try {
        const results = await classifyTransactions(transactions, (done, total) => {
          setAiProgress({ done, total });
        });
        console.log('[DataInput] classifyTransactions 완료, 결과:', results.size);
        for (const tx of transactions) {
          const id = `${tx.date}-${tx.description}-${tx.amount}`;
          const result = results.get(id);
          if (result) {
            tx.category = result.category;
            tx.type = result.type;
            // 구독으로 분류되면 subscriptionId 부여
            if (result.type === 'subscription' && !tx.subscriptionId) {
              tx.subscriptionId = crypto.randomUUID();
            }
          }
        }
      } catch (err) {
        console.error('[DataInput] handlePaste AI 분류 실패:', err);
        // AI 실패해도 기존 분류 유지
      } finally {
        setAiLoading(false);
        setAiProgress(null);
      }
    }
    onPaste(transactions);
  }, [onPaste]);

  const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    console.log('[DataInput] handleFile 호출, 파일:', file?.name);
    if (!file) {
      console.log('[DataInput] handleFile: 파일 없음');
      return;
    }
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      console.log('[DataInput] handleFile onload: 읽은 텍스트 길이:', text?.length);
      if (!text) {
        console.log('[DataInput] handleFile onload: 텍스트 없음');
        return;
      }
      
      // CSV 파싱 API 호출
      console.log('[DataInput] handleFile: /api/parse-csv 호출');
      setAiLoading(true);
      // 파싱 중 표시
      setAiProgress({ done: 0, total: 1, parsing: true });
      try {
        const response = await fetch('/api/parse-csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csvText: text, fileName: file.name }),
        });
        const data = await response.json();
        console.log('[DataInput] handleFile: 파싱 API 응답:', data);
        
        if (!response.ok) {
          throw new Error(data.error || '파싱 실패');
        }
        
        const transactions = data.transactions || [];
        console.log('[DataInput] handleFile: AI 파싱 완료, 거래 수:', transactions.length);
        
        if (transactions.length === 0) {
          alert('거래에 대한 내용을 찾을 수 없습니다. CSV 형식을 확인해주세요.');
          setAiProgress(null);
          setAiLoading(false);
          return;
        }
        
        // 파싱된 거래도 AI로 분류 (병렬)
        setAiLoading(true);
        const parseTxs = transactions as Array<{ date: string; description: string; amount: number; category: string }>;
        // Transaction 객체로 변환 (type 추가)
        const typedTransactions: Transaction[] = parseTxs.map(t => ({
          id: crypto.randomUUID(),
          date: t.date,
          description: t.description,
          amount: t.amount,
          category: t.category || '기타',
          type: 'one-time',
        }));
        // 파싱 완료 → 분류 진행도로 전환
        setAiProgress({ done: 0, total: typedTransactions.filter((t) => t.description).length, parsing: false });
        // 진행도 UI가 보일 시간을 위해 짧은 대기
        await new Promise(resolve => setTimeout(resolve, 50));
        try {
          const results = await classifyTransactions(
            typedTransactions.map(t => ({ description: t.description, amount: t.amount, date: t.date })),
            (done, total) => {
              setAiProgress({ done, total, parsing: false });
            }
          );
          for (const tx of typedTransactions) {
            const id = `${tx.date}-${tx.description}-${tx.amount}`;
            const result = results.get(id);
            if (result) {
              tx.category = result.category;
              tx.type = result.type;
              // 구독으로 분류되면 subscriptionId 부여
              if (result.type === 'subscription' && !tx.subscriptionId) {
                tx.subscriptionId = crypto.randomUUID();
              }
            }
          }
        } catch (err) {
          console.error('[DataInput] handleFile AI 분류 실패:', err);
        } finally {
          setAiLoading(false);
          setAiProgress(null);
        }
        onFile(typedTransactions);
      } catch (err: unknown) {
        console.error('[DataInput] handleFile 파싱 실패:', err);
        const message = err instanceof Error ? err.message : '알 수 없는 오류';
        alert('CSV 파싱에 실패했습니다: ' + message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }, [onFile]);

  return (
    <div className="input-card">
      <div className="input-tabs">
        <button
          className={`input-tab ${tab === 'one-time' ? 'active' : ''}`}
          onClick={() => setTab('one-time')}
        >
          일시불
        </button>
        <button
          className={`input-tab ${tab === 'installment' ? 'active' : ''}`}
          onClick={() => setTab('installment')}
        >
          할부
        </button>
        <button
          className={`input-tab ${tab === 'subscription' ? 'active' : ''}`}
          onClick={() => setTab('subscription')}
        >
          구독·정기
        </button>
      </div>

      <div className="input-form">
        {tab === 'one-time' && (
          <>
            <div className="input-row">
              <label className="input-label">항목</label>
              <input
                className="input-field"
                placeholder="예: 배민 치킨"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>
            <div className="input-row input-row-3">
              <div>
                <label className="input-label">금액 (원)</label>
                <input
                  className="input-field input-amount"
                  type="number"
                  min="1"
                  placeholder="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">날짜</label>
                <input
                  className="input-field input-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">카테고리</label>
                <select
                  className="input-field input-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={aiLoading && !aiError}
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="기타">기타</option>
                </select>
                {aiLoading && !aiError && <span className="ai-loading">AI 분류 중...</span>}
                {aiError && <span className="ai-error">AI 분류 실패 (수동 선택)</span>}
              </div>
            </div>
            <div className="input-row">
              <label className="input-label">메모(선택)</label>
              <input
                className="input-field input-note"
                placeholder="해외결제, 일시불 등 메모"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </>
        )}

        {tab === 'installment' && (
          <>
            <div className="input-row">
              <label className="input-label">항목</label>
              <input
                className="input-field"
                placeholder="예: 냉장고 할부"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>
            <div className="input-row input-row-3">
              <div>
                <label className="input-label">할부 총액 (원)</label>
                <input
                  className="input-field input-amount"
                  type="number"
                  min="1"
                  placeholder="총액"
                  value={installTotal}
                  onChange={(e) => setInstallTotal(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">개월 수</label>
                <input
                  className="input-field input-amount"
                  type="number"
                  min="1"
                  max="60"
                  placeholder="개월"
                  value={installMonths}
                  onChange={(e) => setInstallMonths(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">첫 납부일</label>
                <input
                  className="input-field input-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
            <div className="input-row input-row-3">
              <div>
                <label className="input-label">카테고리</label>
                <select
                  className="input-field input-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={aiLoading && !aiError}
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {aiLoading && !aiError && <span className="ai-loading">AI 분류 중...</span>}
                {aiError && <span className="ai-error">AI 분류 실패 (수동 선택)</span>}
              </div>
              <div>
                <label className="input-label">메모</label>
                <input
                  className="input-field input-note"
                  placeholder="예: 가전 할부"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <div className="input-helper">
                월 납부 예정:{' '}
                {installTotal && installMonths
                  ? `${Math.round(Number(installTotal) / Number(installMonths)).toLocaleString('ko-KR')}원`
                  : '–'}
              </div>
            </div>
          </>
        )}

        {tab === 'subscription' && (
          <>
            <div className="input-row">
              <label className="input-label">항목</label>
              <input
                className="input-field"
                placeholder="예: YouTube Premium"
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
              />
            </div>
            <div className="input-row input-row-3">
              <div>
                <label className="input-label">금액 (원)</label>
                <input
                  className="input-field input-amount"
                  type="number"
                  min="1"
                  placeholder="월 납부액"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">결제일 (매월)</label>
                <input
                  className="input-field input-amount"
                  type="number"
                  min="1"
                  max="31"
                  placeholder="1~31일"
                  value={subDay}
                  onChange={(e) => setSubDay(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">첫 결제일</label>
                <input
                  className="input-field input-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
            </div>
            <div className="input-row input-row-3">
              <div>
                <label className="input-label">카테고리</label>
                <select
                  className="input-field input-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  disabled={aiLoading && !aiError}
                >
                  {DEFAULT_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="구독">구독</option>
                </select>
                {aiLoading && !aiError && <span className="ai-loading">AI 분류 중...</span>}
                {aiError && <span className="ai-error">AI 분류 실패 (수동 선택)</span>}
              </div>
              <div>
                <label className="input-label">메모</label>
                <input
                  className="input-field input-note"
                  placeholder="예: 스트리밍 구독"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <div className="input-helper">매월 {subDay}일 결제 예정</div>
            </div>
          </>
        )}

        <div className="input-actions">
          <button className="input-btn" onClick={handleAdd}>
            거래 추가
          </button>
        </div>
      </div>

      {/* 텍스트 붙여넣기 */}
      <div className="paste-section">
        <div className="paste-label">
          <span>텍스트로 붙여넣기</span>
          <span className="paste-hint">여러 줄: 날짜, 항목, 금액, 카테고리</span>
        </div>
        <textarea
          id="paste-area"
          className="paste-area"
          rows={4}
          placeholder="2026-11-13, 배민 치킨, 25000, 배달\n2026-11-15, YouTube Premium, 10450, 구독\n2026-11-20, 병원비, 24000, 의료"
        />
        <div className="paste-actions">
          <button className="paste-btn" onClick={handlePaste}>
            붙여넣기 분석
          </button>
        </div>
      </div>

      {/* 파일 업로드 */}
      <div className="file-section">
        <div className="paste-label">
          <span>CSV 파일 업로드</span>
          <span className="paste-hint">날짜, 항목, 금액, 카테고리 순서로 된 CSV</span>
        </div>
        <input className="file-input" type="file" accept=".csv" onChange={handleFile} />
        <div className="file-actions">
          <span className="file-hint">
            엑셀(.xlsx)은 여기서 직접 읽지 못해요. CSV로 저장해서 올려주세요.
          </span>
        </div>
      </div>

      {/* AI 분류 진행도 */}
      {aiProgress && (
        <div className="progress-section">
          <div className="progress-bar-bg">
            <div
              className="progress-bar-fill"
              style={{ width: `${aiProgress.parsing ? 100 : (aiProgress.done / aiProgress.total) * 100}%` }}
            />
          </div>
          <div className="progress-text">
            {aiProgress.parsing ? 'CSV 파싱 중...' : `AI 분류 중... ${aiProgress.done} / ${aiProgress.total}건`}
          </div>
        </div>
      )}
    </div>
  );
}
