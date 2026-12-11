import { NextRequest, NextResponse } from 'next/server';

const SOLAR_API_KEY = process.env.SOLAR_API_KEY;
const SOLAR_API_URL = 'https://api.upstage.ai/v1/chat/completions';

const CATEGORIES = [
  '식비',       // 식당 포함 (통합)
  '배달',
  '패스트푸드',
  '카페',
  '편의점',    // 새로 추가
  '통신',
  '교통',
  '의료',
  '보험',
  '쇼핑',
  '취미·여가',
  '해외결제',
  '기타',
];

// AI가 '식당'으로 분류하면 '식비'로 통합
const MERGED_CATEGORIES: Record<string, string> = {
  '식당': '식비',
};

export async function POST(request: NextRequest) {
  if (!SOLAR_API_KEY) {
    return NextResponse.json({ error: 'Solar API key not configured' }, { status: 500 });
  }

  try {
    const body = await request.json();
    console.log('[classify] 요청 본문:', JSON.stringify(body));
    const { description, amount, date } = body;

    console.log('[classify] 파싱 결과:', { description, amount, date });

    if (!description || !amount || !date) {
      console.log('[classify] 필수 필드 누락, 400 반환');
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const userMessage = `거래: "${description}", ${Number(amount).toLocaleString()}원, ${date}\n카테고리: ${CATEGORIES.join(', ')}`;
    const prompt = `${userMessage}\n카테고리와 유형을 JSON으로 답변하세요.\n형식: {"category": "카테고리명", "type": "one-time"|"installment"|"subscription"}\n※ 정기결제·구독·프리미엄·멤버십 등은 type을 subscription으로.`;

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
    let type: 'one-time' | 'installment' | 'subscription' = 'one-time';

    if (data.choices && data.choices[0] && data.choices[0].message) {
      const content = data.choices[0].message.content?.trim() || '';
      console.log('AI response content:', content);

      // JSON 파싱 시도
      try {
        const parsed = JSON.parse(content);
        category = parsed.category || '';
        type = parsed.type || 'one-time';
      } catch {
        // JSON 파싱 실패 - 카테고리만 추출
        console.log('JSON parse failed, extracting category only');
        const validCats = CATEGORIES.concat(['기타']);
        const found = validCats.find(c => content.includes(c));
        if (found) {
          category = found;
        } else {
          // 첫 단어 또는 전체 내용
          category = content.split(' ')[0] || content;
        }

        // 유형 감지 (키워드 기반)
        const subKeywords = ['구독', '프리미엄', '멤버십', '정기', '월정액', '스트리밍', '넷플릭스', '유튜브'];
        if (subKeywords.some(k => content.includes(k))) {
          type = 'subscription';
        }
      }
    } else {
      console.log('Unexpected response structure:', JSON.stringify(data));
    }

    console.log('Extracted category:', category, 'type:', type);
    console.log('Category in list:', CATEGORIES.includes(category));

    // 통합 카테고리 적용
    if (MERGED_CATEGORIES[category]) {
      category = MERGED_CATEGORIES[category];
      console.log('Merged category:', category);
    }

    if (!CATEGORIES.includes(category)) {
      category = '기타';
    }

    return NextResponse.json({ category, type });
  } catch (error) {
    console.error('Classification error:', error);
    return NextResponse.json({ category: '기타', type: 'one-time', error: 'Classification failed' }, { status: 500 });
  }
}
