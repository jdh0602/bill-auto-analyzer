'use client';

import { useState } from 'react';
import { formatNumber } from '@/lib/format';
import { SubscriptionGroup } from '@/lib/subscriptions';

interface SubscriptionReportData {
  subscriptions: SubscriptionGroup[];
  thisMonthTotal: number;
  lastMonthTotal: number;
  month: string;
  candidates: { name: string; months: string[] }[];
  priceChanges: { name: string; previousAmount: number; currentAmount: number }[];
  cancellationSuspects: { name: string; lastPaymentDate: string; daysPastExpected: number }[];
  duplicateGroups: { category: string; count: number; subscriptions: string[] }[];
}

interface SubscriptionReportProps {
  data: SubscriptionReportData;
  today: Date;
}

export default function SubscriptionReport({ data, today }: SubscriptionReportProps) {
  const [report, setReport] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generateReport = async () => {
    setLoading(true);
    setError(null);
    setReport(null);

    try {
      const response = await fetch('/api/subscription-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });

      const result = await response.json();

      if (!response.ok) {
        if (result.timeout) {
          setError('리포트 생성 시간이 초과되었습니다. 다시 시도해 주세요.');
        } else {
          setError(result.error || '리포트 생성 중 오류가 발생했습니다.');
        }
        return;
      }

      setReport(result.report);
    } catch (err) {
      setError('네트워크 오류가 발생했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="report-card">
      <div className="report-header">
        <h4 className="report-title">월간 구독 리포트</h4>
        <button
          className="report-btn"
          onClick={generateReport}
          disabled={loading}
        >
          {loading ? '생성 중...' : '리포트 생성'}
        </button>
      </div>

      {error && (
        <div className="report-error">
          <p>{error}</p>
        </div>
      )}

      {report && (
        <div className="report-content">
          <p className="report-text">{report}</p>
        </div>
      )}

      {!report && !error && !loading && (
        <div className="report-empty">
          <p>구독 데이터가 있으면 리포트를 생성할 수 있습니다.</p>
          <p>&quot;리포트 생성&quot; 버튼을 눌러 AI가 분석한 요약 리포트를 받아보세요.</p>
        </div>
      )}
    </div>
  );
}
