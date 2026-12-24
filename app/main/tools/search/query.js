// 검색어는 모델이 일반 생성으로 만든다. 못 만들면 질문 앞 200자를 쓴다.
// 문맥으로는 이용자의 질문 최근 3개만 준다(파일 글과 이전 답은 주지 않는다).
// 도구 호출 강제는 E2B가 '이 견적이 …' 같은 질문에서 max_tokens까지 호출을 못 끝내 질문 문장이 검색어가 되어 쓰지 않는다.
export const QUERY_LIMIT = 200
const TIMEOUT_MS = 30000

const oneLine = (text) => String(text).replace(/\s+/g, ' ').trim().slice(0, QUERY_LIMIT)

export async function makeQuery({ port, apiKey }, questions, signal) {
  const recent = questions.slice(-3).map((q) => q.slice(0, 1000))
  const question = recent.pop()
  const content = `${recent.length ? `이전 질문:\n${recent.join('\n')}\n\n` : ''}지금 질문:\n${question}`
  try {
    const response = await fetch(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]),
      body: JSON.stringify({
        messages: [
          { role: 'system', content: `오늘은 ${new Date().toLocaleDateString('sv-SE')}이다. 사용자의 지금 질문을 검색창에 넣을 낱말로 바꿔라. 문장으로 쓰지 말고 명사 2~5개만 쓴다. '이', '그', '내' 같은 가리키는 말과 '편이야', '알려 줘' 같은 말은 뺀다. 질문에 답하지 말고 검색어 한 줄만 출력한다. 예: '이 노트북이 비싼 편이야?' -> '노트북 평균 가격'. '그 병원 토요일에도 해?' -> '병원 토요일 진료시간'.` },
          { role: 'user', content },
        ],
        max_tokens: 64,
        temperature: 0,
        chat_template_kwargs: { enable_thinking: false },
      }),
    })
    const choice = (await response.json()).choices?.[0]
    // 첫 줄만 쓰고 모델이 붙인 머리말과 따옴표는 뗀다. 잘린 출력은 쓰지 않는다.
    const line = choice?.finish_reason === 'stop' && choice.message.content.trim().split('\n')[0]
    const query = line && line.replace(/^검색어\s*:\s*/, '').replace(/^["'`]+|["'`]+$/g, '')
    if (query && query.trim()) return oneLine(query)
  } catch {
    // 아래의 질문 문장을 쓴다.
  }
  return oneLine(question)
}
