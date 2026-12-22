/** 숫자를 한국어식 콤마 표기로 */
export function formatNumber(n: number | null | undefined): string {
  if (n == null || isNaN(Number(n))) return '–';
  return Math.round(Number(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 짧은 월 레이블: 2026-11 → "2026년 11월" */
export function formatMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${y}년 ${m}월`;
}

/** 상대적 증감 표시 */
export function deltaText(cur: number, prev: number): string {
  if (prev == null || prev === 0) return '기준 없음';
  const diff = cur - prev;
  const sign = diff > 0 ? '↑' : diff < 0 ? '↓' : '–';
  const pct = prev > 0 ? Math.round((diff / prev) * 100) : 0;
  return `${sign} ${pct}% (${formatNumber(Math.abs(diff))}원 ${diff > 0 ? '증가' : diff < 0 ? '감소' : '유지'})`;
}

/** 로컬 시간대 기준 YYYY-MM-DD (toISOString은 UTC라 한국에서 하루 밀릴 수 있음) */
export function toDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
