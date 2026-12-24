// 검색어는 모델이 만든다. 호출을 강제하고, 못 만들면 질문 앞 200자를 쓴다.
// 문맥으로는 이용자의 질문 최근 3개만 준다(파일 글과 이전 답은 주지 않는다).
export const QUERY_LIMIT = 200
const TIMEOUT_MS = 30000

const TOOL = {
  type: 'function',
  function: { name: 'search', description: '웹에서 찾는다', parameters: { type: 'object', properties: { query: { type: 'string', description: '검색어' } }, required: ['query'] } },
}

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
          { role: 'system', content: `오늘은 ${new Date().toLocaleDateString('sv-SE')}이다. 지금 질문에 답하려면 웹에서 찾아야 할 검색어를 search 도구로 만들어라. 검색어는 핵심 낱말 몇 개만 쓰고 '뭐야', '무엇인가', '알려 줘' 같은 말은 넣지 마라.` },
          { role: 'user', content },
        ],
        tools: [TOOL],
        tool_choice: 'required',
        max_tokens: 128,
        temperature: 0,
        chat_template_kwargs: { enable_thinking: false },
      }),
    })
    const choice = (await response.json()).choices?.[0]
    const query = choice?.finish_reason !== 'length' && JSON.parse(choice.message.tool_calls[0].function.arguments).query
    if (typeof query === 'string' && query.trim()) return oneLine(query)
  } catch {
    // 아래의 질문 문장을 쓴다.
  }
  return oneLine(question)
}
