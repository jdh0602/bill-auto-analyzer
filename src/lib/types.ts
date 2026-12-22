export type TransactionType = 'one-time' | 'installment' | 'subscription';

export interface RepeatRule {
  period: 'monthly' | 'weekly' | 'daily' | 'yearly';
  dayOfMonth?: number;   // 1~31 (monthly/yearly)
  dayOfWeek?: number;    // 0(일)~6(토) (weekly)
  month?: number;        // 1~12 (yearly: 결제 월)
}

export interface Subscription {
  id: string;
  displayName: string;   // 화면에 보이는 이름 (사용자가 수정 가능)
  aliases: string[];     // 이 구독으로 인식할 원문 가맹점명 (정규화된 값)
  repeatRule: RepeatRule;
}

export interface Transaction {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  amount: number; // 원 (정수 권장)
  category: string;
  type: TransactionType;
  note?: string;
  // 할부 정보 (type === 'installment'일 때 유의미)
  installmentMonths?: number;   // 전체 할부 개월 수
  installmentTotal?: number;    // 할부 총액
  installmentPaid?: number;     // 그달까지 납부한 할부금 합계
  installmentInstallNo?: number;// 이번 회차 번호 (1부터)
  // 구독 그룹 묶기
  subscriptionId?: string;
  // 반복 규칙 (subscription일 때)
  repeatRule?: RepeatRule;
}

export interface MonthProjection {
  month: string; // YYYY-MM
  confirmed: number;         // 그달 확정 지출 (그달 날짜 거래 합계)
  remainingInstallments: number;  // 그달에 남은 할부 납부 예정
  remainingSubscriptions: number;  // 그달에 예정된 구독
  variableEstimate: number;        // 변동지출 예상 (일평균 방식 등)
  total: number;                   // 확정 + 남은 할부/구독 + 변동예상
  breakdown: {
    confirmed: number;
    installments: number;
    subscriptions: number;
    variable: number;
  };
}

export interface CategorySummary {
  category: string;
  color: string;
  total: number;
  count: number;
  share: number; // %)
}

export type ProjectionMode = 'daily-average' | 'zero' | 'latest-month';

export type Mode = 'full' | 'installment-sub-only';

export interface SpendingData {
  transactions: Transaction[];
  subscriptions?: Subscription[]; // 이전 버전 데이터에는 없음
  categories: Record<string, string>; // category -> color hex
  month: string; // 현재 보고 있는 달 YYYY-MM
}
