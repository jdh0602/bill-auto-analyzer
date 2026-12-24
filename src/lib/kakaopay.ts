import { Transaction } from './types';

/** 카카오페이 거래내역(날짜 / 사용처 / 금액 / 상태)을 AI 없이 읽는다 */

export interface KakaoPayResult {
  payments: Transaction[];
  /** 이체·송금·충전처럼 지출인지 사용자가 판단해야 하는 출금 */
  transfers: Transaction[];
  /** 제외한 입금 건수 */
  deposits: number;
  /** 제외한 취소·실패 건수 */
  canceled: number;
  /** 읽지 못한 행 번호 */
  unreadable: number[];
}

function toDate(value: unknown): string | null {
  // 엑셀 날짜는 시간대가 없어 UTC 값이 곧 표에 적힌 날짜다
  if (value instanceof Date) return isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
  if (typeof value === 'number') return toDate(new Date(Math.round((value - 25569) * 86400) * 1000));
  const m = String(value ?? '').match(/^\s*(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : null;
}

function toAmount(value: unknown): number | null {
  if (typeof value === 'number') return value;
  const s = String(value ?? '').replace(/[,원₩\s]/g, '').replace(/[−–]/, '-');
  return /^[+-]?\d+$/.test(s) ? Number(s) : null;
}

export function parseKakaoPay(rows: readonly (readonly unknown[])[]): KakaoPayResult | null {
  const headerIndex = rows.findIndex((r) => {
    const cells = r.map((c) => String(c ?? '').trim());
    return ['날짜', '사용처', '금액'].every((h) => cells.includes(h));
  });
  if (headerIndex < 0) return null;

  const header = rows[headerIndex].map((c) => String(c ?? '').trim());
  const col = { date: header.indexOf('날짜'), name: header.indexOf('사용처'), amount: header.indexOf('금액'), status: header.indexOf('상태') };
  const result: KakaoPayResult = { payments: [], transfers: [], deposits: 0, canceled: 0, unreadable: [] };

  rows.slice(headerIndex + 1).forEach((row, i) => {
    if (row.every((c) => c === null || c === undefined || c === '')) return;
    const date = toDate(row[col.date]);
    const description = String(row[col.name] ?? '').trim();
    const amount = toAmount(row[col.amount]);
    if (!date || !description || amount === null) {
      result.unreadable.push(headerIndex + i + 2);
      return;
    }
    if (col.status >= 0 && /취소|실패/.test(String(row[col.status] ?? ''))) {
      result.canceled++;
      return;
    }
    if (amount >= 0) {
      result.deposits++;
      return;
    }
    const tx: Transaction = { id: crypto.randomUUID(), date, description, amount: -amount, category: '기타', type: 'one-time' };
    (/이체|송금|충전/.test(description) ? result.transfers : result.payments).push(tx);
  });
  return result;
}
