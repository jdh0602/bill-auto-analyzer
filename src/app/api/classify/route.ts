import { NextRequest, NextResponse } from 'next/server';

const SOLAR_API_KEY = process.env.SOLAR_API_KEY;
const SOLAR_API_URL = 'https://api.upstage.ai/v1/solar-1-mini-chat/completions';

const CATEGORIES = [
  '식비',
  '배달',
  '패스트푸드',
  '식당',
  '카페',
  '구독',
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

const SYSTEM_PROMPT = `당신은 지출 내역을 카테고리로 분류하는 도우미입니다.
다음 거래를 보고 아래 카테고리 중 하나로만 분류하세요.
답변은 카테고리명 한 줄로만 작성하세요. 다른 설명은 하지 마세요.

카테고리: ${CATEGORIES.join(', ')}`;

export async function POST(request: NextRequest) {
  if (!SOLAR_API_KEY) {
    return NextResponse.json({ error: 'Solar API key not configured' }, { status: 500 });
  }

  try {
    const body = await request.json();
    const { description, amount, date } = body;

    if (!description || !amount || !date) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const userMessage = `거래: "${description}", ${Number(amount).toLocaleString()}원, ${date}\n카테고리:`;

    const response = await fetch(SOLAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SOLAR_API_KEY}`,
      },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userMessage },
        ],
        model: 'solar-1-mini-chat',
        max_tokens: 10,
        temperature: 0.1,
      }),
    });

    if (!response.ok) {
      throw new Error(`Solar API error: ${response.status}`);
    }

    const data = await response.json();
    let category = data.choices?.[0]?.message?.content?.trim() || '';

    if (!CATEGORIES.includes(category)) {
      category = '기타';
    }

    return NextResponse.json({ category });
  } catch (error) {
    console.error('Classification error:', error);
    return NextResponse.json({ category: '기타', error: 'Classification failed' }, { status: 500 });
  }
}
