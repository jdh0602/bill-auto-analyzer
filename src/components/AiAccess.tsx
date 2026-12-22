'use client';

import { FormEvent, useEffect, useState } from 'react';

/** AI 기능이 잠겨 있을 때만 비밀번호 입력란을 보여 준다 */
export default function AiAccess() {
  const [message, setMessage] = useState<string | null>(null);
  const [canUnlock, setCanUnlock] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => {
    fetch('/api/session').then(async (res) => {
      if (res.ok) return;
      setCanUnlock(res.status === 401);
      setMessage((await res.json()).error);
    }).catch(() => {});
  }, []);

  const unlock = async (e: FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    setPassword('');
    setMessage(res?.ok ? null : res ? '비밀번호가 맞지 않습니다.' : '네트워크 오류가 발생했습니다.');
  };

  if (!message) return null;
  return (
    <form className="input-form" onSubmit={unlock}>
      <label className="input-label" htmlFor="app-password">{message}</label>
      {canUnlock && (
        <div className="input-row">
          <input id="app-password" className="input-field" type="password" autoComplete="current-password"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <button className="input-btn" type="submit" disabled={!password}>AI 기능 열기</button>
        </div>
      )}
    </form>
  );
}
