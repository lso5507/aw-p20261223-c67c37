// 모델 호출은 이 모듈에만 둔다.
import { sseEvents } from './sse.js'

export const SYSTEM_PROMPT = '짧고 자연스러운 한국어로 답해 줘.'

export class ContextFullError extends Error {}

/**
 * 답을 스트리밍으로 받는다.
 * @returns {Promise<{text:string, firstMs:number|null, tps:number|null, stopped:boolean, truncated:boolean}>}
 */
export async function streamChat({ port, apiKey, messages, system = SYSTEM_PROMPT, maxTokens = 2048, signal, onDelta, fetchImpl = fetch }) {
  let history = messages
  let truncated = false
  for (;;) {
    try {
      const result = await once({ port, apiKey, messages: history, system, maxTokens, signal, onDelta, fetchImpl })
      return { ...result, truncated }
    } catch (error) {
      // 대화가 모델의 문맥보다 길면 가장 오래된 주고받기부터 빼고 다시 보낸다.
      if (!(error instanceof ContextFullError) || history.length <= 1) throw error
      history = history.slice(1)
      while (history.length > 1 && history[0].role !== 'user') history = history.slice(1)
      truncated = true
    }
  }
}

async function once({ port, apiKey, messages, system, maxTokens, signal, onDelta, fetchImpl }) {
  const started = performance.now()
  let text = ''
  let firstMs = null
  let tps = null
  try {
    const response = await fetchImpl(`http://127.0.0.1:${port}/v1/chat/completions`, {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        messages: [{ role: 'system', content: system }, ...messages],
        stream: true,
        temperature: 0.7,
        top_p: 0.9,
        max_tokens: maxTokens,
        chat_template_kwargs: { enable_thinking: false },
      }),
    })
    if (!response.ok) {
      const body = await response.text()
      if (body.includes('exceed_context_size')) throw new ContextFullError()
      throw new Error(`모델 응답 오류 ${response.status}: ${body.slice(0, 300)}`)
    }
    let finished = false
    for await (const event of sseEvents(response.body)) {
      if (event.error) throw new Error(event.error.message ?? '생성 오류')
      const choice = event.choices?.[0]
      // 생각 내용(reasoning_content)은 답에 넣지 않는다.
      const delta = choice?.delta?.content
      if (delta) {
        firstMs ??= performance.now() - started
        text += delta
        onDelta?.(delta)
      }
      if (choice?.finish_reason) finished = true
      if (event.timings?.predicted_per_second) tps = event.timings.predicted_per_second
    }
    if (!finished) throw new Error('답이 끝나기 전에 연결이 닫혔습니다.')
  } catch (error) {
    if (signal?.aborted) return { text, firstMs, tps, stopped: true }
    throw error
  }
  return { text, firstMs, tps, stopped: false }
}
