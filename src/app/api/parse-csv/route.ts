import { NextRequest, NextResponse } from 'next/server';

const SOLAR_API_KEY = process.env.SOLAR_API_KEY;
const SOLAR_API_URL = 'https://api.upstage.ai/v1/chat/completions';

export async function POST(request: NextRequest) {
  if (!SOLAR_API_KEY) {
    return NextResponse.json({ error: 'Solar API key not configured' }, { status: 500 });
  }

  try {
    const body = await request.json();
    const { csvText, fileName } = body;

    if (!csvText) {
      return NextResponse.json({ error: 'CSV text is required' }, { status: 400 });
    }

    const prompt = `당신은 CSV 파일을 거래 데이터로 파싱하는 전문가입니다.

다음 CSV 데이터를 분석하여 거래 목록으로 변환해주세요.

## 출력 형식 (JSON 배열)
[
  { "date": "YYYY-MM-DD", "description": "항목명", "amount": 숫자(원), "category": "카테고리" }
]

## 규칙
1. **date는 YYYY-MM-DD 형식**이어야 하며, 거래 날짜의 월을 정확히 읽을 것
2. amount는 숫자(원 단위), **지출(출금)만 포함**할 것
3. description은 거래 항목명
4. category는 식비, 배달, 패스트푸드, 카페, 편의점, 쇼핑, 교통, 의료, 통신, 구독, 취미·여가, 해외결제, 기타 등

## 제외 규칙 (중요)
- **자동이체/이체 거래 제외**: "자동이체", "계좌이체", "내부이체", "이체", "카카오페이 이체" 등 내 자산 간 이동은 포함하지 않음
- **입금 거래 제외**: "입금", "입금됨", "입금완료", "+금액" 등 돈이 들어오는 거래는 지출이 아니므로 제외
- **표 머리말, 계좌정보, 안내문, 라벨 등은 제외**: 실제 거래 내역만 추출
- **거래가 없으면 빈 배열 []**

## CSV 데이터
csvText`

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
            content: prompt.replace('csvText', csvText),
          },
        ],
        reasoning_effort: 'medium',
      }),
    });

    if (!response.ok) {
      throw new Error(`Solar API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content?.trim() || '[]';

    // JSON 파싱
    let parsed: Array<{ date: string; description: string; amount: number; category: string }> = [];
    try {
      // 코드 블록에서 JSON 추출
      const jsonMatch = content.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        parsed = JSON.parse(jsonMatch[0]);
      } else {
        parsed = JSON.parse(content);
      }
    } catch {
      // JSON 파싱 실패 시 원시 텍스트 반환
      return NextResponse.json({
        error: 'AI 응답 파싱 실패',
        raw: content.substring(0, 500),
      }, { status: 500 });
    }

    // 유효한 거래만 필터링
    const validTransactions = parsed.filter(t =>
      t.date && t.description && typeof t.amount === 'number' && t.amount > 0
    );

    return NextResponse.json({
      transactions: validTransactions,
      rawResponse: content.substring(0, 1000),
    });
  } catch (error) {
    console.error('Parse CSV error:', error);
    return NextResponse.json({ error: 'Parse failed' }, { status: 500 });
  }
}
