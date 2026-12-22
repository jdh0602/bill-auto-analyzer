import { TransactionType } from './types';

export const CATEGORIES = [
  '식비', '배달', '패스트푸드', '카페', '편의점', '통신', '교통',
  '의료', '보험', '쇼핑', '취미·여가', '해외결제', '기타',
];

export const CLASSIFY_BATCH_SIZE = 25;

export interface Classification {
  category: string;
  type: TransactionType;
}
