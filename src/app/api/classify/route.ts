import { NextRequest, NextResponse } from 'next/server';

const SOLAR_API_KEY = process.env.SOLAR_API_KEY;
const SOLAR_API_URL = 'https://api.upstage.ai/v1/chat/completions';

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

    const userMessage = `거래: "${description}", ${Number(amount).toLocaleString()}원, ${date}\n카테고리: ${CATEGORIES.join(', ')}`;
    const prompt = `${userMessage}\n카테고리만 답변하세요.`;

    console.log('Prompt:', prompt);

    const response = await fetch(SOLAR_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SOLAR_API_KEY}`,
      },
      body: JSON.stringify({
        model: 'solar-mini-4-5',
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        reasoning_effort: 'medium',
      }),
    });

    console.log('Solar API status:', response.status);

    const data = await response.json();
    console.log('Solar API response:', JSON.stringify(data, null, 2));

    let category = '';
    if (data.choices && data.choices[0] && data.choices[0].message) {
      category = data.choices[0].message.content?.trim() || '';
    } else {
      console.log('Unexpected response structure:', JSON.stringify(data));
    }

    console.log('Extracted category:', category);
    console.log('Category in list:', CATEGORIES.includes(category));

    if (!CATEGORIES.includes(category)) {
      category = '기타';
    }

    return NextResponse.json({ category });
  } catch (error) {
    console.error('Classification error:', error);
    return NextResponse.json({ category: '기타', error: 'Classification failed' }, { status: 500 });
  }
}