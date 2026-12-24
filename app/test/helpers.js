import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { Controller } from '../main/controller.js'
import { flushWrites } from '../main/store.js'

export const tmp = async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), '구간 '))
  // 남은 저장을 마치고 지운다. Windows·Mac은 지우는 중에 파일이 생기거나 열려 있으면 실패한다.
  t.after(async () => {
    await flushWrites()
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  return dir
}

/** OpenAI 호환 응답을 흉내 낸다. reply(messages)가 null이면 오류, undefined면 앞부분만 보내고 멈춘다. */
async function fakeModel(t, reply, queryReply) {
  const queries = []
  const seen = []
  const systems = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const request = JSON.parse(body)
    // 토큰 세기는 한 글자를 한 토큰으로 흉내 낸다.
    if (req.url === '/apply-template') return res.end(JSON.stringify({ prompt: request.messages.map((m) => m.content).join('\n') }))
    if (req.url === '/tokenize') return res.end(JSON.stringify({ tokens: Array.from({ length: request.content.length }) }))
    // 검색어 만들기. queryReply가 문자열이면 도구 호출, 아니면 호출 없음.
    if (request.tools) {
      queries.push(request)
      const query = queryReply(request.messages)
      const calls = typeof query === 'string' ? [{ function: { name: 'search', arguments: JSON.stringify({ query }) } }] : undefined
      return res.end(JSON.stringify({ choices: [{ finish_reason: calls ? 'tool_calls' : 'stop', message: { content: '', tool_calls: calls } }] }))
    }
    const { messages } = request
    systems.push(messages[0].content)
    seen.push(messages.slice(1))
    const text = reply(messages)
    if (text === null) return res.writeHead(500).end('boom')
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: text ?? '반' } }] })}\n\n`)
    if (text === undefined) return
    res.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }], timings: { predicted_per_second: 20 } })}\n\ndata: [DONE]\n\n`)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => (server.closeAllConnections(), server.close()))
  return { port: server.address().port, seen, systems, queries }
}

export async function setup(t, { dataDir, reply = () => '안녕하세요', queryReply = () => '검색어', downloadFetch, extract, ...options } = {}) {
  // 정리는 등록한 순서로 돈다. 폴더 삭제가 실패해도 서버는 닫히도록 서버를 먼저 연다.
  const model = await fakeModel(t, reply, queryReply)
  dataDir ??= await tmp(t)
  const events = []
  const opened = []
  let waiting = []
  const controller = new Controller({
    dataDir,
    memoryGB: 8,
    downloadFetch,
    extract,
    ...options,
    llama: {
      start: async (options) => (opened.push(options), { port: model.port, apiKey: 'k', device: { gpu: false, label: 'CPU' }, loadMs: 1 }),
      stop: async () => {},
    },
    emitState() {},
    emitChat: (event) => {
      events.push(structuredClone(event))
      if (event.type === 'done') waiting.splice(0).forEach((done) => done())
    },
  })
  await controller.init()
  // 마지막에 고른 모델은 뒤에서 열린다. 끝나기 전에 임시 폴더를 지우지 않게 기다린다.
  const { selected } = controller.settings
  while (selected && controller.local[selected]?.installed && controller.engine.status !== 'ready') {
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  const answered = () => new Promise((resolve) => waiting.push(resolve))
  const ask = async (conversationId, text) => {
    const done = answered()
    assert.equal(await controller.send(conversationId, text), true)
    await done
    await controller.flush()
    return controller.history.conversations[0]
  }
  return { controller, dataDir, events, opened, ask, seen: model.seen, systems: model.systems, queries: model.queries, answered }
}

/** 크기만 맞춘 가짜 대신 작은 GGUF를 불러와 연다. */
export async function openImported(s, name = '내 모델.gguf') {
  const file = path.join(s.dataDir, name)
  await writeFile(file, 'GGUF-test')
  const { key } = await s.controller.importFile(file)
  await s.controller.open(key)
  return { key, file }
}

