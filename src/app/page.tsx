'use client';

import { useState, useEffect, useRef } from 'react';

export default function Home() {
  const [count, setCount] = useState(0);
  const directCount = useRef(0);
  const directMsgEl = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const btn = document.getElementById('direct-btn');
    const msg = document.getElementById('direct-msg');
    if (btn && msg) {
      btn.addEventListener('click', () => {
        directCount.current += 1;
        (document.getElementById('direct-count') as HTMLSpanElement).textContent =
          String(directCount.current);
        msg.style.display = 'inline';
      });
    }
  }, []);

  return (
    <main style={{ maxWidth: 640, margin: '40px auto', padding: '0 20px', fontFamily: 'sans-serif' }}>
      <h1 style={{ fontSize: 20, fontWeight: 700 }}>이벤트 테스트</h1>
      <p style={{ color: '#666', marginBottom: 24 }}>네 가지로 브라우저 이벤트 동작 여부를 비교</p>

      {/* 1) React useState + onClick */}
      <div style={{ marginBottom: 16, padding: 14, background: '#f6f7f9', borderRadius: 8, border: '1px solid #e5e5e7' }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>1) React useState + onClick</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button
            onClick={() => setCount((c) => c + 1)}
            style={{ padding: '10px 20px', background: '#3b82f6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
          >
            클릭 (현재 {count}회)
          </button>
          {count > 0 && (
            <span style={{ padding: '8px 12px', background: '#dbeafe', color: '#1e40af', borderRadius: 6, fontSize: 13 }}>
              state 변경됨
            </span>
          )}
        </div>
      </div>

      {/* 2) 바닐라 onclick (컴포넌트가 렌더링할 때 부착된 inline handler) */}
      <div style={{ marginBottom: 16, padding: 14, background: '#f6f7f9', borderRadius: 8, border: '1px solid #e5e5e7' }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>2) 바닐라 onclick (inline handler)</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button
            onClick={() => {
              const el = document.getElementById('v-count') as HTMLSpanElement;
              const msg = document.getElementById('v-msg') as HTMLSpanElement | null;
              const n = Number(el.textContent) + 1;
              el.textContent = String(n);
              if (msg) msg.style.display = 'inline';
            }}
            style={{ padding: '10px 20px', background: '#14b8a6', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
          >
            바닐라 클릭
          </button>
          <span id="v-count" style={{ padding: '8px 12px', background: '#f0f0f2', borderRadius: 6, fontSize: 13 }}>0</span>
          <span id="v-msg" style={{ padding: '8px 12px', background: '#d1fae5', color: '#065f46', borderRadius: 6, fontSize: 13, display: 'none' }}>
            DOM 직접 변경됨
          </span>
        </div>
      </div>

      {/* 3) 단순 링크 (a 태그) */}
      <div style={{ marginBottom: 16, padding: 14, background: '#f6f7f9', borderRadius: 8, border: '1px solid #e5e5e7' }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>3) 링크 (a 태그) — 새 창</h2>
        <a
          href="https://example.com"
          target="_blank"
          rel="noopener noreferrer"
          style={{ padding: '10px 20px', background: '#8b5cf6', color: '#fff', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer', textDecoration: 'none', display: 'inline-block' }}
        >
          example.com 새 창 열기
        </a>
        <p style={{ fontSize: 12, color: '#666', marginTop: 8 }}>
          클릭 시 새 창이 뜨면 브라우저 click 이벤트 자체는 살아 있다.
        </p>
      </div>

      {/* 4) useEffect로 hydrate 후 직접 addEventListener 부착 */}
      <div style={{ padding: 14, background: '#fff7ed', borderRadius: 8, border: '1px solid #fed7aa' }}>
        <h2 style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>4) useEffect로 hydrate 후 직접 부착</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <button id="direct-btn" style={{ padding: '10px 20px', background: '#78716c', color: '#fff', border: 'none', borderRadius: 8, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
            직접 부착 onclick
          </button>
          <span id="d-count" style={{ padding: '8px 12px', background: '#f0f0f2', borderRadius: 6, fontSize: 13 }}>0</span>
          <span id="d-msg" style={{ padding: '8px 12px', background: '#ecfdf5', color: '#065f46', borderRadius: 6, fontSize: 13, display: 'none' }}></span>
        </div>
        <p style={{ fontSize: 11, color: '#78716c', marginTop: 6 }}>
          React useEffect가 정상 동작하면 이 버튼도 반응한다.
        </p>
      </div>

      <p style={{ fontSize: 12, color: '#9d9da2', marginTop: 18, borderTop: '1px solid #e5e5e7', paddingTop: 10 }}>
        <strong>결과 해석</strong><br />
        1)2)3)4) 모두 안 됨 → 이 환경이 JS 이벤트 자체를 막음 (프록시/샌드박스 제한)<br />
        1)만 안 되고 2)3)4) 되면 → React onClick/hydration 문제 (Next.js App Router 이 환경)<br />
        4)만 안 되면 → useEffect 미발동 (앞서 확인한 패턴과 동일)
      </p>
    </main>
  );
}
