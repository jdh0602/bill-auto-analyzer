import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: '지출 시각화 — 월말 예상 누적 그래프',
  description: '월 지출을 날짜별로 정리하고 누적 그래프로 보여주는 도구. 확정 지출과 월말 예상 총지출을 한 화면에서 확인하세요.',
  icons: {
    icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="20" fill="%233b82f6"/><text y="68" font-size="56" x="50" text-anchor="middle" fill="white" font-family="sans-serif" font-weight="700">∑</text></svg>',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
