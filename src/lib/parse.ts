import { Transaction } from './types';

/**
 * 텍스트/CSV 입력을 파싱해 거래 배열로 만든다.
 * - 한 줄에 한 거래: "YYYY-MM-DD, 항목, 금액, 카테고리" (CSV, 쉼표/탭/공백 구분 지원)
 * - 여러 줄 텍스트도 처리
 * - 헤더 행(날짜, 항목, 금액 등)이 보이면 스킵
 */
export function parseTextInput(text: string): { transactions: Transaction[]; errors: string[] } {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const transactions: Transaction[] = [];
  const errors: string[] = [];
  let headerSkipped = false;
  let samsungFormat = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    // 삼성카드 명세서 형식 감지: "이용일,이용구분,가맹점,이용금액" 헤더
    if (!samsungFormat && line.includes('이용일') && line.includes('가맹점') && line.includes('이용금액')) {
      samsungFormat = true;
      headerSkipped = true;
      continue;
    }

    // 일반 헤더 행 건너뛰기
    if (!headerSkipped) {
      const lower = line.toLowerCase();
      if (lower.includes('날짜') || lower.includes('항목') || lower.includes('amount') || lower.includes('description')) {
        headerSkipped = true;
        continue;
      }
      headerSkipped = true; // 첫 줄은 데이터라고 가정
    }

    // 삼성카드 형식 처리
    if (samsungFormat) {
      // 요약 행(일시불합계 등) 건너뛰기
      const first = line.split(',')[0]?.trim();
      if (!first || /^일시불합계|할부합계|총합계|합계$/i.test(first) || first === '') {
        continue;
      }

      // 삼성카드 열(빈 필드 포함): 이용일(0), 이용구분(1), 가맹점(2), 이용금액(3),
      // 총할부금액(4), 이용혜택(5), 혜택금액(6), 개월(7), 회차(8), 원금(9), ...
      const parts = splitRowAll(line);
      if (parts.length < 10) {
        errors.push(`${i + 1}행: 형식이 맞지 않습니다 → ${line}`);
        continue;
      }

      // 이용일(YYYYMMDD) → YYYY-MM-DD
      const dateRaw = parts[0];
      const date = samsungDate(dateRaw);
      if (!date) {
        errors.push(`${i + 1}행: 날짜를 읽을 수 없습니다 → ${dateRaw}`);
        continue;
      }

      // 가맹점 → 항목
      const description = parts[2]?.trim() || '항목 없음';

      // 원금(parts[9])만 사용, 0/빈값이면 건 제외
      const amountRaw = parts[9];
      const amount = parseAmount(amountRaw);
      if (!amount || amount <= 0) {
        continue; // 원금 0원(포인트 결제 등)이면 거래 제외
      }

      transactions.push({
        id: crypto.randomUUID(),
        date,
        description,
        amount,
        category: '기타',
        type: 'one-time',
        note: undefined,
      });
      continue;
    }

    // 일반 형식 처리 (기존 로직)
    const parts = splitRow(line);
    if (parts.length < 2) {
      errors.push(`${i + 1}행: 형식이 맞지 않습니다 → ${line}`);
      continue;
    }

    const [dateRaw, descRaw, amountRaw, catRaw, ...rest] = parts;

    const date = parseDate(dateRaw);
    if (!date) {
      errors.push(`${i + 1}행: 날짜를 읽을 수 없습니다 → ${dateRaw}`);
      continue;
    }

    const amount = parseAmount(amountRaw);
    if (!amount || amount <= 0) {
      errors.push(`${i + 1}행: 금액을 읽을 수 없습니다 → ${amountRaw}`);
      continue;
    }

    const description = descRaw || '항목 없음';
    const category = (catRaw || '기타').trim();
    const note = rest.join(', ').trim();

    transactions.push({
      id: crypto.randomUUID(),
      date,
      description,
      amount,
      category,
      type: 'one-time',
      note: note || undefined,
    });
  }

  return { transactions, errors };
}

/** 행을 쉼표/탭으로 분리 (큰따옴표 안 구분자는 보존, 빈 필드도 유지) */
function splitRowAll(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQuote = !inQuote;
    else if ((ch === ',' || ch === '\t') && !inQuote) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result; // 빈 필드도 그대로 반환
}

/** 행을 쉼표/탭으로 분리 (큰따옴표 안 구분자는 보존) */
function splitRow(line: string): string[] {
  return splitRowAll(line).filter((s) => s !== '');
}

/** 날짜 파싱: YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD, MM/DD, MM월 DD일, YYYY년 MM월 DD일 등 */
function parseDate(raw: string): string | null {
  let s = raw.replace(/[년월일]/g, '-').replace(/\./g, '-').replace(/\//g, '-').trim();
  // 한글 날짜: "8월 13일", "2026년 11월 13일" 등
  const m = s.match(/^(\d{4})?-?(\d{1,2})[- ]?(월)?[- ]?(\d{1,2})[- ]?(일)?$/);
  if (m) {
    const year = m[1] ? Number(m[1]) : new Date().getFullYear();
    const month = Number(m[2]);
    const day = Number(m[4]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  // YYYY-MM-DD 형태 정규식 확인
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const d = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!isNaN(d.getTime())) return iso[0];
  }
  return null;
}

/** 금액 파싱: "1,234,567", "123,456원", "$1,200", "1200.00" → 정수 원 */
function parseAmount(raw: string): number | null {
  let s = raw.replace(/["']/g, '').replace(/[원,$]/g, '').replace(/,/g, '').trim();
  const v = Number(s);
  if (!isNaN(v) && v > 0) return Math.round(v);
  return null;
}

/** 삼성카드 날짜 형식(YYYYMMDD) → YYYY-MM-DD */
function samsungDate(raw: string): string | null {
  const m = raw.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
