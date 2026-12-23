import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CATALOG } from '../shared/catalog.js'
import { fitOf, recommendedKey, toGB } from '../shared/fit.js'
import { speedLine } from '../shared/format.js'
import { isSendKey } from '../shared/ime.js'
import { streamChat } from '../main/chat.js'
import { filterLog } from '../main/diag.js'
import { parseDevice } from '../main/llama.js'
import { sseEvents } from '../main/sse.js'
import { judgeKorean } from '../scripts/judge.mjs'

test('조합 중 Enter와 Shift+Enter는 전송하지 않는다', () => {
  const key = (extra) => ({ key: 'Enter', nativeEvent: { isComposing: false, keyCode: 13, ...extra } })
  assert.equal(isSendKey(key()), true)
  assert.equal(isSendKey(key({ isComposing: true })), false)
  assert.equal(isSendKey(key({ keyCode: 229 })), false)
  assert.equal(isSendKey({ ...key(), shiftKey: true }), false)
})

test('메모리 판정과 미리 선택', () => {
  const [e4b] = CATALOG
  assert.equal(toGB(8 * 1024 ** 3 - 2e8), 8)
  assert.deepEqual([4, 8, 16].map((gb) => fitOf(gb, e4b)), ['short', 'tight', 'ok'])
  assert.equal(recommendedKey(8), 'gemma4-e2b')
  assert.equal(recommendedKey(16), 'gemma4-e4b')
  for (const m of CATALOG) assert.match(m.sha256, /^[0-9a-f]{64}$/)
})

test('속도 값이 없으면 "-"', () => {
  assert.equal(speedLine(1840, 16.2), '첫 글자 1.8초 · 16토큰/초')
  assert.equal(speedLine(null, undefined), '첫 글자 - · -')
})

const chunks = async function* (text, size) {
  const bytes = new TextEncoder().encode(text)
  for (let i = 0; i < bytes.length; i += size) yield bytes.slice(i, i + size)
}

test('SSE: 한글이 청크 경계에서 잘려도 깨지지 않는다', async () => {
  const body = 'data: {"a":"안녕하세요"}\r\n\r\ndata: {"a":"반가워"}\n\ndata: [DONE]\n\n'
  const got = []
  for await (const event of sseEvents(chunks(body, 2))) got.push(event.a)
  assert.deepEqual(got, ['안녕하세요', '반가워'])
})

const sse = (...events) => chunks(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''), 7)

test('대화: 생각 내용은 빼고, 문맥 초과면 오래된 주고받기를 뺀다', async () => {
  const sent = []
  const fetchImpl = async (_url, init) => {
    const { messages } = JSON.parse(init.body)
    sent.push(messages.length)
    if (messages.length > 2) return new Response('{"error":{"type":"exceed_context_size_error"}}', { status: 400 })
    return {
      ok: true,
      body: sse(
        { choices: [{ delta: { reasoning_content: '생각' } }] },
        { choices: [{ delta: { content: '네' } }] },
        { choices: [{ delta: {}, finish_reason: 'stop' }], timings: { predicted_per_second: 12 } },
      ),
    }
  }
  const messages = ['user', 'assistant', 'user'].map((role) => ({ role, content: role }))
  const result = await streamChat({ port: 1, apiKey: 'k', messages, fetchImpl })
  assert.deepEqual(sent, [4, 2])
  assert.equal(result.text, '네')
  assert.equal(result.truncated, true)
  assert.equal(result.tps, 12)
})

test('대화: 끝맺음 없이 끊기면 오류', async () => {
  const fetchImpl = async () => ({ ok: true, body: sse({ choices: [{ delta: { content: '네' } }] }) })
  await assert.rejects(streamChat({ port: 1, apiKey: 'k', messages: [{ role: 'user', content: 'q' }], fetchImpl }))
})

test('로그에서 실제 장치를 읽는다', () => {
  assert.deepEqual(parseDevice(['0 I load_tensors:   CPU_Mapped model buffer size = 1 MiB']), { gpu: false, label: 'CPU' })
  assert.deepEqual(
    parseDevice([
      '0 I cmn  common_param:   - Vulkan0 : Intel(R) Iris(R) Xe Graphics (8000 MiB, 7000 MiB free)',
      '0 I load_tensors:      Vulkan0 model buffer size = 1 MiB',
    ]),
    { gpu: true, label: 'GPU (Intel(R) Iris(R) Xe Graphics)' },
  )
  assert.equal(parseDevice(['0 I load_tensors:   MTL0_Mapped model buffer size = 1 MiB']).label, 'GPU (MTL0)')
})

test('진단 기록: 사용자 폴더를 가리고 대화 줄은 뺀다', () => {
  const out = filterLog(
    ['E failed to open C:\\Users\\홍길동\\AppData\\m.gguf', 'prompt: 비밀 error', '{"content":"비밀","error":1}', 'slot idle'],
    'C:\\Users\\홍길동',
  )
  assert.deepEqual(out, ['E failed to open ~\\AppData\\m.gguf'])
})

test('CI 판정', () => {
  assert.equal(judgeKorean('비 오는 날에는 책을 읽거나 요리를 해 보세요.'), null)
  assert.match(judgeKorean('비 오는 날에는 读书 책을 읽거나 요리를 해 보세요.'), /섞였/)
  assert.match(judgeKorean('Sure, here are two ideas.'), /한글/)
})
