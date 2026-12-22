import { openDB, DBSchema, IDBPDatabase } from 'idb';
import { SpendingData, Subscription } from './types';

interface SpendDB extends DBSchema {
  data: {
    key: string;
    value: SpendingData;
  };
  classificationMemory: {
    key: string;  // 항목명 (lowercase, 공백 정규화)
    value: { category: string; type: string };
  };
}

const DB_NAME = 'spend-viz';
const STORE_NAME = 'data';
const KEY = 'current';

let dbPromise: Promise<IDBPDatabase<SpendDB>> | null = null;

function getDB(): Promise<IDBPDatabase<SpendDB>> {
  if (!dbPromise) {
    dbPromise = openDB<SpendDB>(DB_NAME, 3, {
      async upgrade(db, oldVersion, _newVersion, tx) {
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains('classificationMemory')) {
          db.createObjectStore('classificationMemory');
        } else if (oldVersion < 3) {
          // v2에서는 AI 호출 실패도 '기타'로 기억됐으므로 지워서 다시 분류되게 한다
          let cursor = await tx.objectStore('classificationMemory').openCursor();
          while (cursor) {
            if (cursor.value.category === '기타' && cursor.value.type === 'one-time') await cursor.delete();
            cursor = await cursor.continue();
          }
        }
      },
    });
  }
  return dbPromise;
}

const DEFAULT_CATEGORIES: SpendingData['categories'] = {
  식비: '#EF4444',
  배민: '#F59E0B',
  패스트푸드: '#F97316',
  식당: '#FBBF24',
  카페: '#84CC16',
  구독: '#3B82F6',
  통신: '#6366F1',
  교통: '#8B5CF6',
  의료: '#EC4899',
  보험: '#14B8A6',
  쇼핑: '#06B6D4',
  취미·여가: '#F472B6',
  해외결제: '#64748B',
  기타: '#78716C',
  미지급: '#A1A1AA',
};

export async function loadData(): Promise<SpendingData> {
  try {
    const db = await getDB();
    const raw = await db.get(STORE_NAME, KEY);
    if (!raw) {
      return { transactions: [], categories: DEFAULT_CATEGORIES, month: '' };
    }
    return raw;
  } catch (e) {
    console.error('[loadData] IndexedDB 오류:', e);
    return { transactions: [], categories: DEFAULT_CATEGORIES, month: '' };
  }
}

export async function saveData(data: SpendingData): Promise<void> {
  const db = await getDB();
  await db.put(STORE_NAME, data, KEY);
}

export async function addTransactions(newTx: SpendingData['transactions']): Promise<SpendingData> {
  const data = await loadData();
  const seen = new Set(data.transactions.map((t) => t.id));
  const added = newTx.filter((t) => !seen.has(t.id));
  data.transactions = [...data.transactions, ...added];
  await saveData(data);
  return data;
}

export async function replaceTransactions(txs: SpendingData['transactions']): Promise<SpendingData> {
  const data = await loadData();
  data.transactions = txs;
  await saveData(data);
  return data;
}

/** 거래와 구독 정보를 한 번에 저장 */
export async function saveLedger(transactions: SpendingData['transactions'], subscriptions: Subscription[]): Promise<void> {
  const data = await loadData();
  await saveData({ ...data, transactions, subscriptions });
}

export async function updateCategory(category: string, color: string): Promise<void> {
  const data = await loadData();
  data.categories[category] = color;
  await saveData(data);
}

export async function setMonth(month: string): Promise<void> {
  const data = await loadData();
  data.month = month;
  await saveData(data);
}

/**
 * 분류 결과 메모리: 항목명 → { category, type }
 */
function normalizeDescription(desc: string): string {
  return desc.replace(/[·,.\s]+/g, ' ').trim().toLowerCase();
}

export async function getClassificationMemory(desc: string): Promise<{ category: string; type: string } | null> {
  const db = await getDB();
  const key = normalizeDescription(desc);
  const result = await db.get('classificationMemory', key);
  return result || null;
}

export async function setClassificationMemory(desc: string, category: string, type: string): Promise<void> {
  const db = await getDB();
  const key = normalizeDescription(desc);
  await db.put('classificationMemory', { category, type }, key);
}

export async function getAllClassificationMemory(): Promise<Map<string, { category: string; type: string }>> {
  const db = await getDB();
  const keys = await db.getAllKeys('classificationMemory');
  const map = new Map<string, { category: string; type: string }>();
  for (const key of keys) {
    const value = await db.get('classificationMemory', key as string);
    if (value) {
      map.set(key as string, value);
    }
  }
  return map;
}
