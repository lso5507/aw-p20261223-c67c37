// 문맥 8,192 토큰 안에 지시문·자료·앞 대화·질문·답 자리를 맞춘다. 글자 수가 아니라 모델의 토크나이저로 센다.
export const CONTEXT = 8192
export const ANSWER_TOKENS = 1536
const MARGIN = 64
export const PROMPT_LIMIT = CONTEXT - ANSWER_TOKENS - MARGIN

async function post({ port, apiKey }, route, body) {
  const response = await fetch(`http://127.0.0.1:${port}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  })
  if (!response.ok) throw new Error(`${route} ${response.status}`)
  return response.json()
}

// 세지 못하면 글자 수로 어림한다. 생성이 문맥을 넘으면 chat.js가 앞 대화를 덜어 다시 보낸다.
export async function countText(server, text) {
  try {
    return (await post(server, '/tokenize', { content: text })).tokens.length
  } catch {
    return text.length
  }
}

async function countMessages(server, messages) {
  try {
    const { prompt } = await post(server, '/apply-template', { messages, chat_template_kwargs: { enable_thinking: false } })
    return (await post(server, '/tokenize', { content: prompt, add_special: true, parse_special: true })).tokens.length
  } catch {
    return messages.reduce((sum, m) => sum + m.content.length, 0)
  }
}

/**
 * 예산에 들어가도록 가장 오래된 주고받기부터 뺀다. 자료가 든 지시문(system)은 빼지 않는다.
 * @returns {Promise<{history:object[], truncated:boolean}|null>} 마지막 질문 하나도 들어가지 않으면 null
 */
export async function fitHistory(server, system, messages) {
  let history = messages
  while ((await countMessages(server, [{ role: 'system', content: system }, ...history])) > PROMPT_LIMIT) {
    if (history.length <= 1) return null
    history = history.slice(1)
    while (history.length > 1 && history[0].role !== 'user') history = history.slice(1)
  }
  return { history, truncated: history.length < messages.length }
}
