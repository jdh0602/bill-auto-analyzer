/**
 * AI 호출 공통 모듈. OpenAI 호환 Chat Completions API면 환경변수만 바꿔 쓸 수 있다.
 * AI_API_KEY / AI_BASE_URL / AI_MODEL (선택: AI_REASONING_EFFORT)
 * AI_API_KEY가 없으면 기존 SOLAR_API_KEY 설정으로 동작한다.
 */
function config() {
  if (process.env.AI_API_KEY) {
    return { key: process.env.AI_API_KEY, baseUrl: process.env.AI_BASE_URL, model: process.env.AI_MODEL };
  }
  return { key: process.env.SOLAR_API_KEY, baseUrl: 'https://api.upstage.ai/v1', model: 'solar-mini-4-5' };
}

export async function askAI(prompt: string, timeoutMs: number): Promise<string> {
  const { key, baseUrl, model } = config();
  if (!key || !baseUrl || !model) throw new Error('AI 환경변수(AI_API_KEY, AI_BASE_URL, AI_MODEL)가 설정되지 않았습니다.');

  const effort = process.env.AI_REASONING_EFFORT;
  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      ...(effort ? { reasoning_effort: effort } : {}),
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`AI API 오류: ${response.status}`);

  const content = (await response.json()).choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new Error('AI API가 빈 응답을 반환했습니다.');
  return content.trim();
}

/** 응답에서 JSON 배열만 꺼낸다 (코드 블록이나 설명이 섞여 있어도 처리) */
export function parseJsonArray(content: string): unknown[] {
  const match = content.match(/\[[\s\S]*\]/);
  if (!match) throw new Error('AI 응답에 JSON 배열이 없습니다.');
  return JSON.parse(match[0]);
}
