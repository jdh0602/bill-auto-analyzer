'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { Transaction } from '@/lib/types';
import { formatNumber, toDateStr } from '@/lib/format';
import { parseTextInput } from '@/lib/parse';
import { classifyTransactions } from '@/lib/ai';
import { parseKakaoPay } from '@/lib/kakaopay';
import { PasswordRequiredError, readXlsxRows } from '@/lib/xlsx';
import AiAccess from './AiAccess';

type InputTab = 'one-time' | 'installment' | 'subscription';

interface DataInputProps {
  currentMonth: string;
  categories: Record<string, string>;
  onAdd: (txs: Transaction[]) => void;
  /** 이미 등록된 거래를 뺀 목록을 반환 */
  filterNew: (txs: Transaction[]) => Transaction[];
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
  return toDateStr(new Date());
}

export default function DataInput({ onAdd, filterNew, onPaste, onFile }: DataInputProps) {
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
  const [notice, setNotice] = useState<string | null>(null);
  // 비밀번호를 기다리는 엑셀 파일. 비밀번호는 저장하지 않고 새로고침 전까지만 기억한다
  const [lockedFile, setLockedFile] = useState<File | null>(null);
  const [filePassword, setFilePassword] = useState('');
  const [fileError, setFileError] = useState<string | null>(null);
  const [transfers, setTransfers] = useState<Transaction[]>([]);
  const [selectedTransfers, setSelectedTransfers] = useState<Set<string>>(new Set());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 항목 입력 시 AI 자동 분류 (디바운스 500ms)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!desc.trim() || tab === 'installment' || tab === 'subscription') return;

    debounceRef.current = setTimeout(async () => {
      setAiLoading(true);
      setAiError(false);
      try {
        const [result] = await classifyTransactions([{ description: desc.trim(), amount: Number(amount) || 0 }]);
        if (!result) {
          setAiError(true);
          return;
        }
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

  /** 중복을 빼고 AI로 분류한 뒤 등록한다 */
  const importTransactions = useCallback(async (parsed: Transaction[], submit: (txs: Transaction[]) => void, extra: string[] = []) => {
    const fresh = filterNew(parsed);
    const skipped = parsed.length - fresh.length;
    if (fresh.length === 0) {
      setNotice([skipped > 0 ? `${skipped}건 모두 이미 등록된 거래라 추가하지 않았어요.` : '추가할 결제 내역이 없어요.', ...extra].join(' '));
      return;
    }
    setAiProgress({ done: 0, total: fresh.length });
    const results = await classifyTransactions(fresh, (done, total) => setAiProgress({ done, total }));
    submit(fresh.map((tx, i) => ({ ...tx, ...results[i] })));

    const failed = results.filter((r) => !r).length;
    setNotice([
      `${fresh.length}건을 추가했어요.`,
      skipped > 0 && `이미 등록된 ${skipped}건은 건너뛰었어요.`,
      failed > 0 && `${failed}건은 AI 분류에 실패해 원래 카테고리로 넣었어요.`,
      ...extra,
    ].filter(Boolean).join(' '));
  }, [filterNew]);

  const handlePaste = useCallback(async () => {
    const el = document.getElementById('paste-area') as HTMLTextAreaElement | null;
    const text = el?.value ?? '';
    if (!text.trim()) return;
    const { transactions, errors } = parseTextInput(text);
    if (transactions.length === 0) {
      alert(errors.join('\n') || '읽을 수 있는 거래가 없습니다.');
      return;
    }
    setNotice(null);
    setAiLoading(true);
    try {
      await importTransactions(transactions, onPaste);
    } finally {
      setAiLoading(false);
      setAiProgress(null);
    }
  }, [importTransactions, onPaste]);

  const importXlsx = useCallback(async (file: File, password: string) => {
    setNotice(null);
    setFileError(null);
    setTransfers([]);
    setSelectedTransfers(new Set());
    setAiLoading(true);
    setAiProgress({ done: 0, total: 1, parsing: true });
    try {
      const result = parseKakaoPay(await readXlsxRows(file, password || undefined));
      if (!result) throw new Error('날짜, 사용처, 금액 열을 찾지 못했어요. 카카오페이 거래내역 파일인지 확인해 주세요.');
      setLockedFile(null);
      setTransfers(filterNew(result.transfers));
      await importTransactions(result.payments, onFile, [
        result.deposits > 0 && `입금 ${result.deposits}건은 제외했어요.`,
        result.canceled > 0 && `취소·실패 ${result.canceled}건은 제외했어요.`,
        result.unreadable.length > 0 && `읽지 못한 행이 있어요: ${result.unreadable.join(', ')}행.`,
      ].filter((x): x is string => Boolean(x)));
    } catch (err: unknown) {
      if (err instanceof PasswordRequiredError) {
        setLockedFile(file);
      } else if (err instanceof Error && err.name === 'WrongPasswordError') {
        setLockedFile(file);
        setFileError(err.message);
      } else {
        setFileError(err instanceof Error ? err.message : '파일을 읽지 못했어요.');
      }
    } finally {
      setAiLoading(false);
      setAiProgress(null);
    }
  }, [filterNew, importTransactions, onFile]);

  const handleTransfersAdd = useCallback(async () => {
    const chosen = transfers.filter((t) => selectedTransfers.has(t.id));
    setTransfers([]);
    setSelectedTransfers(new Set());
    if (chosen.length === 0) return;
    setAiLoading(true);
    try {
      await importTransactions(chosen, onFile);
    } finally {
      setAiLoading(false);
      setAiProgress(null);
    }
  }, [transfers, selectedTransfers, importTransactions, onFile]);

  const handleFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setLockedFile(null);
    setFileError(null);
    if (/\.xlsx?$/i.test(file.name)) {
      input.value = '';
      await importXlsx(file, filePassword);
      return;
    }
    setNotice(null);
    setAiLoading(true);
    setAiProgress({ done: 0, total: 1, parsing: true });
    try {
      const csvText = await file.text();
      input.value = '';
      const response = await fetch('/api/parse-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csvText }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || '파싱 실패');

      const rows = data.transactions as { date: string; description: string; amount: number; category?: string }[];
      if (rows.length === 0) {
        alert('거래에 대한 내용을 찾을 수 없습니다. CSV 형식을 확인해주세요.');
        return;
      }
      await importTransactions(rows.map((t) => ({
        id: crypto.randomUUID(),
        date: t.date,
        description: t.description,
        amount: t.amount,
        category: t.category || '기타',
        type: 'one-time',
      })), onFile);
    } catch (err: unknown) {
      alert('CSV 파싱에 실패했습니다: ' + (err instanceof Error ? err.message : '알 수 없는 오류'));
    } finally {
      setAiLoading(false);
      setAiProgress(null);
    }
  }, [importTransactions, importXlsx, filePassword, onFile]);

  return (
    <div className="input-card">
      <AiAccess />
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
          <span>파일 업로드</span>
          <span className="paste-hint">카카오페이 엑셀 또는 CSV</span>
        </div>
        <input className="file-input" type="file" accept=".xlsx,.csv" disabled={aiLoading} onChange={handleFile} />
        <div className="file-actions">
          <span className="file-hint">
            카카오페이에서 받은 엑셀을 그대로 올리세요. 비밀번호는 이 브라우저 밖으로 나가지 않고, 새 거래의 사용처와 금액만 분류를 위해 AI로 보내요.
          </span>
        </div>
        {lockedFile && (
          <form className="file-panel" onSubmit={(e) => { e.preventDefault(); importXlsx(lockedFile, filePassword); }}>
            <label className="input-label" htmlFor="file-password">{lockedFile.name}의 비밀번호</label>
            <input
              id="file-password"
              className="input-field"
              type="password"
              autoComplete="off"
              autoFocus
              value={filePassword}
              onChange={(e) => setFilePassword(e.target.value)}
            />
            <button className="paste-btn" type="submit" disabled={!filePassword || aiLoading}>열기</button>
          </form>
        )}
        {fileError && <p className="ai-error" role="alert">{fileError}</p>}
        {transfers.length > 0 && (
          <div className="file-panel">
            <span className="input-label">이체·송금·충전 {transfers.length}건은 아직 넣지 않았어요. 실제 지출만 골라 주세요.</span>
            {transfers.map((t) => (
              <label key={t.id} className="transfer-row">
                <input
                  type="checkbox"
                  checked={selectedTransfers.has(t.id)}
                  onChange={() => setSelectedTransfers((prev) => {
                    const next = new Set(prev);
                    if (!next.delete(t.id)) next.add(t.id);
                    return next;
                  })}
                />
                <span>{t.date.slice(5)}</span>
                <span className="transfer-name">{t.description}</span>
                <span>{formatNumber(t.amount)}원</span>
              </label>
            ))}
            <button className="paste-btn" disabled={aiLoading} onClick={handleTransfersAdd}>
              {selectedTransfers.size > 0 ? `${selectedTransfers.size}건 지출로 추가` : '모두 제외'}
            </button>
          </div>
        )}
      </div>

      {notice && <div className="file-section" role="status"><span className="file-hint">{notice}</span></div>}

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
            {aiProgress.parsing ? '파일 읽는 중...' : `AI 분류 중... ${aiProgress.done} / ${aiProgress.total}건`}
          </div>
        </div>
      )}
    </div>
  );
}
