import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { access, chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { Controller } from '../main/controller.js'
import { HfError, listGguf, parseRepo, safeName } from '../main/hf.js'
import { contextFor } from '../main/history.js'
import { loadSettings } from '../main/settings.js'
import { LlamaServer } from '../main/llama.js'
import { flushWrites } from '../main/store.js'
import { CATALOG } from '../shared/catalog.js'
import { askedCount, exportText, resultRows } from '../shared/results.js'

const tmp = async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), '구간 '))
  // 남은 저장을 마치고 지운다. Windows·Mac은 지우는 중에 파일이 생기거나 열려 있으면 실패한다.
  t.after(async () => {
    await flushWrites()
    await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })
  return dir
}
const exists = (file) => access(file).then(() => true, () => false)
const sha = (data) => createHash('sha256').update(data).digest('hex')

/** OpenAI 호환 응답을 흉내 낸다. reply(messages)가 null이면 오류, undefined면 앞부분만 보내고 멈춘다. */
async function fakeModel(t, reply) {
  const seen = []
  const server = createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { messages } = JSON.parse(body)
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
  return { port: server.address().port, seen }
}

async function setup(t, { dataDir, reply = () => '안녕하세요', downloadFetch } = {}) {
  // 정리는 등록한 순서로 돈다. 폴더 삭제가 실패해도 서버는 닫히도록 서버를 먼저 연다.
  const model = await fakeModel(t, reply)
  dataDir ??= await tmp(t)
  const events = []
  const opened = []
  let waiting = []
  const controller = new Controller({
    dataDir,
    memoryGB: 8,
    downloadFetch,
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
    assert.equal(controller.send(conversationId, text), true)
    await done
    await controller.flush()
    return controller.history.conversations[0]
  }
  return { controller, dataDir, events, opened, ask, seen: model.seen, answered }
}

/** 크기만 맞춘 가짜 대신 작은 GGUF를 불러와 연다. */
async function openImported(s, name = '내 모델.gguf') {
  const file = path.join(s.dataDir, name)
  await writeFile(file, 'GGUF-test')
  const { key } = await s.controller.importFile(file)
  await s.controller.open(key)
  return { key, file }
}

test('추천 목록 8개는 고정 revision 주소와 64자리 해시를 갖는다', () => {
  assert.equal(CATALOG.length, 8)
  assert.equal(new Set(CATALOG.map((m) => m.key)).size, 8)
  for (const m of CATALOG) {
    assert.match(m.sha256, /^[0-9a-f]{64}$/, m.key)
    assert.match(m.url, /\/resolve\/[0-9a-f]{40}\/.+\.gguf$/, m.key)
    assert.ok(m.size > 1e9 && m.memRecommended >= m.memMinimum && m.note && m.license && m.source, m.key)
  }
})

test('대화와 채점이 저장되고 재시작 뒤에도 남으며, 이어지는 질문에 앞 대화를 보낸다', async (t) => {
  const s = await setup(t)
  await openImported(s)
  let c = await s.ask(null, '첫 질문')
  c = await s.ask(c.id, '그럼 더 짧게')
  assert.deepEqual(s.seen[1].map((m) => m.content), ['첫 질문', '안녕하세요', '그럼 더 짧게'])
  assert.equal(c.title, '첫 질문')
  assert.deepEqual(s.events.slice(0, 3).map((e) => e.type), ['start', 'delta', 'done'])
  await s.controller.grade(c.id, c.messages[1].id, 'good')
  await s.controller.grade(c.id, c.messages[3].id, 'bad')
  await s.controller.grade(c.id, c.messages[0].id, 'good') // 질문은 채점하지 않는다

  const again = await setup(t, { dataDir: s.dataDir })
  const [saved] = again.controller.history.conversations
  assert.deepEqual(saved.messages.map((m) => m.grade), [undefined, 'good', undefined, 'bad'])
  assert.equal(saved.messages[1].tps, 20)
  await again.controller.grade(saved.id, saved.messages[3].id, null)
  await again.controller.flush()
  const file = JSON.parse(await readFile(path.join(s.dataDir, 'history.json'), 'utf8'))
  assert.equal('grade' in file.conversations[0].messages[3], false)
})

test('결과 집계와 저장 파일이 저장 데이터와 같다', async (t) => {
  const s = await setup(t)
  const { key } = await openImported(s)
  let c = await s.ask(null, '하나')
  assert.deepEqual(resultRows(s.controller.history.conversations, s.controller.state().models), [], '채점이 없으면 빈 목록')
  c = await s.ask(c.id, '둘')
  await s.ask(null, '셋')
  await s.controller.grade(c.id, c.messages[1].id, 'good')
  await s.controller.grade(c.id, c.messages[3].id, 'bad')
  const rows = resultRows(s.controller.history.conversations, s.controller.state().models)
  assert.equal(rows.length, 1)
  assert.deepEqual([rows[0].key, rows[0].asked, rows[0].good, rows[0].bad, rows[0].tps], [key, 3, 1, 1, 20])
  assert.equal(askedCount(s.controller.history.conversations), 3)
  const text = s.controller.exportText()
  assert.match(text, /\| 내 모델 \| 3 \| 1 \| 1 \| 50% \| \d+\.\d초 \| 20토큰\/초 \|/)
  assert.match(text, /채점: 괜찮음/)
  assert.ok(text.indexOf('## 하나') < text.indexOf('## 셋'), '오래된 대화부터')
  assert.match(exportText([], []), /물어본 횟수 0/)
})

test('생성 오류 뒤 다시 답 받기, 못 받은 질문은 다음 문맥에서 뺀다', async (t) => {
  let broken = true
  const s = await setup(t, { reply: () => (broken ? null : '됐어요') })
  await openImported(s)
  const c = await s.ask(null, '질문')
  assert.equal(c.messages[1].status, 'error')
  broken = false
  const done = s.answered()
  assert.equal(s.controller.retry(c.id), true)
  await done
  await s.controller.flush()
  assert.deepEqual(c.messages.map((m) => [m.role, m.content]), [['user', '질문'], ['assistant', '됐어요']])
  assert.equal(s.controller.retry(c.id), false)
  assert.deepEqual(
    contextFor([{ role: 'user', content: 'a' }, { role: 'assistant', content: '', status: 'error' }, { role: 'user', content: 'b' }]),
    [{ role: 'user', content: 'b' }],
  )
})

test('답을 쓰던 중에 끝내면 받은 부분까지 저장한 뒤 마친다', async (t) => {
  const s = await setup(t, { reply: () => undefined })
  await openImported(s)
  assert.equal(s.controller.send(null, '질문'), true)
  while (!s.events.some((e) => e.type === 'delta')) await new Promise((resolve) => setTimeout(resolve, 5))
  s.controller.stopChat()
  await s.controller.flush()
  const file = JSON.parse(await readFile(path.join(s.dataDir, 'history.json'), 'utf8'))
  const answer = file.conversations[0].messages[1]
  assert.deepEqual([answer.content, answer.status], ['반', 'stopped'])
})

test('빈 글은 보내지 않고, 모델이 준비되지 않으면 받지 않는다', async (t) => {
  const s = await setup(t)
  assert.equal(s.controller.send(null, '안녕'), false)
  await openImported(s)
  assert.equal(s.controller.send(null, '  \n '), false)
  assert.equal(s.controller.history.conversations.length, 0)
})

test('답을 쓰던 중에 꺼진 기록은 오류로 읽고, 깨진 파일은 .bak으로 남긴다', async (t) => {
  const dir = await tmp(t)
  const conversations = [{ id: '1', title: 'x', messages: [{ id: 'a', role: 'assistant', content: '반', status: 'writing' }] }]
  await writeFile(path.join(dir, 'history.json'), JSON.stringify({ conversations }))
  await writeFile(path.join(dir, 'library.json'), '{깨짐')
  const s = await setup(t, { dataDir: dir })
  assert.equal(s.controller.history.conversations[0].messages[0].status, 'error')
  assert.ok(await exists(path.join(dir, 'library.json.bak')))
})

test('PC 파일 불러오기: GGUF만 받고, 없어지면 알리며, 빼도 원본은 남는다', async (t) => {
  const s = await setup(t)
  const bad = path.join(s.dataDir, '아님.gguf')
  await writeFile(bad, 'hello')
  assert.deepEqual(await s.controller.importFile(bad), { error: 'NOT_GGUF' })
  assert.deepEqual(await s.controller.importFile(path.join(s.dataDir, 'a-00001-of-00002.gguf')), { error: 'SPLIT' })
  assert.deepEqual(await s.controller.importFile(path.join(s.dataDir, '없음.gguf')), { error: 'MISSING' })

  const { key, file } = await openImported(s, '한글 모델.gguf')
  assert.deepEqual([s.opened[0].modelDir, s.opened[0].modelFile], [s.dataDir, '한글 모델.gguf'])
  const c = await s.ask(null, '안녕')

  await rm(file)
  await s.controller.rescan()
  assert.equal(s.controller.state().models.find((m) => m.key === key).installed, false)

  const moved = path.join(s.dataDir, '옮김.gguf')
  await writeFile(moved, 'GGUF-moved')
  assert.deepEqual(await s.controller.importFile(moved, key), { key }, '다시 찾기는 같은 항목')
  assert.equal(s.controller.state().models.find((m) => m.key === key).installed, true)

  await s.controller.remove(key)
  assert.ok(await exists(moved))
  assert.equal(s.controller.state().models.some((m) => m.key === key), false)
  assert.equal(s.controller.state().engine.status, 'idle')
  assert.equal(s.controller.state().selected, null)
  assert.equal(s.controller.history.conversations[0].id, c.id, '대화는 남는다')
})

const REV = 'a'.repeat(40)
const DATA = Buffer.from('GGUF-fake-weights')

function fakeHf(overrides = {}) {
  const calls = []
  const routes = {
    '/api/models/org/repo': { sha: REV, gated: false, private: false, cardData: { license: 'mit' } },
    [`/api/models/org/repo/tree/${REV}?recursive=true`]: [
      { type: 'file', path: 'sub/작은-Q4.gguf', size: DATA.length, lfs: { oid: sha(DATA), size: DATA.length } },
      { type: 'file', path: 'mmproj-f16.gguf', size: 3, lfs: { oid: sha(DATA), size: 3 } },
      { type: 'file', path: 'big-00001-of-00002.gguf', size: 3, lfs: { oid: sha(DATA), size: 3 } },
      { type: 'file', path: 'nohash.gguf', size: 3 },
      { type: 'file', path: 'README.md', size: 3 },
    ],
    ...overrides,
  }
  const impl = async (url) => {
    calls.push(url)
    const u = new URL(url)
    const route = routes[u.pathname + u.search]
    if (u.pathname.includes('/resolve/')) return new Response(DATA, { status: 200 })
    if (typeof route === 'number') return new Response('', { status: route })
    return route ? Response.json(route) : new Response('', { status: 401 })
  }
  return { impl, calls }
}

test('저장소 주소 해석', () => {
  assert.equal(parseRepo(' org/repo '), 'org/repo')
  assert.equal(parseRepo('https://huggingface.co/org/repo/tree/main?x=1'), 'org/repo')
  assert.equal(parseRepo('huggingface.co/org/repo/'), 'org/repo')
  for (const bad of ['', 'repo', '../..', 'https://example.com/org/repo', 'org/repo/extra']) assert.throws(() => parseRepo(bad), HfError, bad)
  assert.equal(safeName('..\\a/b:c?.gguf'), 'b_c_.gguf')
})

test('GGUF 목록: 지원하지 않는 파일은 빼고, 각 실패는 코드로 알린다', async () => {
  const { files, license } = await listGguf('org/repo', fakeHf().impl)
  assert.deepEqual(files.map((f) => f.name), ['sub/작은-Q4.gguf'])
  assert.equal(license, 'mit')
  assert.equal(files[0].url, `https://huggingface.co/org/repo/resolve/${REV}/sub/${encodeURIComponent('작은-Q4.gguf')}`)
  const code = (input, impl) => listGguf(input, impl).then(() => 'ok', (e) => e.code)
  assert.equal(await code('no/repo', fakeHf().impl), 'NOT_FOUND')
  assert.equal(await code('org/repo', fakeHf({ '/api/models/org/repo': { sha: REV, gated: 'manual' } }).impl), 'GATED')
  assert.equal(await code('org/repo', fakeHf({ [`/api/models/org/repo/tree/${REV}?recursive=true`]: [] }).impl), 'NONE')
  assert.equal(await code('org/repo', fakeHf({ '/api/models/org/repo': 500 }).impl), 'NET')
  assert.equal(await code('org/repo', async () => Promise.reject(new TypeError('offline'))), 'NET')
})

test('직접 추가: 목록에서 고른 파일을 해시 확인 후 받고, 삭제하면 파일과 항목이 지워진다', async (t) => {
  const hf = fakeHf()
  const s = await setup(t, { downloadFetch: hf.impl })
  assert.deepEqual(await s.controller.findFiles('org/repo'), { files: [{ name: 'sub/작은-Q4.gguf', size: DATA.length }] })
  assert.equal(await s.controller.addFromRepo('https://evil.example/x.gguf'), null, '목록에 없는 것은 받지 않는다')
  const key = await s.controller.addFromRepo('sub/작은-Q4.gguf')
  await s.controller.download?.done
  const model = s.controller.state().models.find((m) => m.key === key)
  assert.deepEqual([model.custom, model.name, model.installed], ['hf', '작은-Q4', true])
  const file = path.join(s.dataDir, 'models', key, '작은-Q4.gguf')
  assert.ok(await exists(file))

  const again = await setup(t, { dataDir: s.dataDir })
  assert.equal(again.controller.state().models.find((m) => m.key === key).installed, true, '재시작 뒤에도 남는다')
  await again.controller.remove(key)
  assert.equal(await exists(file), false)
  assert.equal(again.controller.state().models.length, 8)
})

test('모델을 바꾸느라 취소한 열기가 새 서버를 끝내지 않는다', { skip: process.platform === 'win32' }, async (t) => {
  const dir = await tmp(t)
  const bin = path.join(dir, 'fake-server.mjs')
  await writeFile(
    bin,
    `#!${process.execPath}
import { createServer } from 'node:http'
const args = process.argv.slice(2)
const port = Number(args[args.indexOf('--port') + 1])
const slow = args[args.indexOf('-m') + 1] === 'slow'
createServer((req, res) => res.writeHead(slow ? 503 : 200).end('{}')).listen(port, '127.0.0.1')
`,
    { mode: 0o755 },
  )
  const llama = new LlamaServer({ binPath: bin })
  t.after(() => llama.killNow())
  for (const delay of [0, 400]) {
    const abort = new AbortController()
    const first = llama.start({ modelDir: dir, modelFile: 'slow', signal: abort.signal }).then(() => 'ok', () => 'cancelled')
    await new Promise((resolve) => setTimeout(resolve, delay))
    abort.abort()
    const second = await llama.start({ modelDir: dir, modelFile: 'fast' })
    assert.equal(await first, 'cancelled')
    await new Promise((resolve) => setTimeout(resolve, 500))
    assert.equal((await fetch(`http://127.0.0.1:${second.port}/health`)).status, 200)
  }
})

test('모양이 틀린 저장 파일은 백업하고 시작하며, 앞선 백업을 덮어쓰지 않는다', async (t) => {
  const dir = await tmp(t)
  const history = path.join(dir, 'history.json')
  const good = { id: 'a', title: '남는 대화', createdAt: 1, messages: [] }
  await writeFile(history, '{"conversations":{}}')
  await writeFile(path.join(dir, 'library.json'), '{"models":{"a":1}}')
  await writeFile(path.join(dir, 'settings.json'), '[1]')
  const s = await setup(t, { dataDir: dir })
  assert.deepEqual(s.controller.history.conversations, [])
  assert.deepEqual(s.controller.library.models, [])
  assert.equal(s.controller.settings.useGpu, true)
  assert.equal(await readFile(`${history}.bak`, 'utf8'), '{"conversations":{}}')

  await writeFile(history, JSON.stringify({ conversations: [good, null, { id: 'b', title: '깨짐' }] }))
  const again = await setup(t, { dataDir: dir })
  assert.deepEqual(again.controller.history.conversations.map((c) => c.id), ['a'])
  const backups = (await readdir(dir)).filter((n) => n.startsWith('history.json') && n.endsWith('.bak'))
  assert.equal(backups.length, 2)
  assert.equal(await readFile(`${history}.bak`, 'utf8'), '{"conversations":{}}')
  assert.equal((await loadSettings(path.join(dir, '없음.json'))).useGpu, true)
})

test('읽기 권한이 없는 기록 파일은 시작을 실패시키고 그대로 둔다', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, async (t) => {
  const dir = await tmp(t)
  const history = path.join(dir, 'history.json')
  await writeFile(history, '{"conversations":[]}')
  await chmod(history, 0)
  await assert.rejects(setup(t, { dataDir: dir }), (error) => error.code === 'EACCES' && error.path === history)
  await chmod(history, 0o600)
  assert.equal(await readFile(history, 'utf8'), '{"conversations":[]}')
})

test('앱 폴더 안의 받은 모델은 PC 파일로 등록하지 않는다', async (t) => {
  const s = await setup(t)
  const file = path.join(s.dataDir, 'models', 'x', 'a.gguf')
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, 'GGUF-test')
  assert.deepEqual(await s.controller.importFile(file), { error: 'OWN' })
  assert.deepEqual(s.controller.library.models, [])
})

test('크기가 같은 새 revision을 다시 추가해도 받아 둔 파일의 기록은 바뀌지 않는다', async (t) => {
  const s = await setup(t)
  const listing = (revision, sha256) => ({ repo: 'o/r', revision, license: 'mit', files: [{ name: 'a.gguf', size: 9, sha256, url: 'http://x' }] })
  s.controller.startDownload = async () => {}
  s.controller.listing = listing('1', 'a'.repeat(64))
  const key = await s.controller.addFromRepo('a.gguf')
  const file = s.controller.modelPath(s.controller.find(key))
  await mkdir(path.dirname(file), { recursive: true })
  await writeFile(file, 'GGUF-test')
  s.controller.listing = listing('2', 'b'.repeat(64))
  assert.equal(await s.controller.addFromRepo('a.gguf'), key)
  assert.equal(s.controller.find(key).sha256, 'a'.repeat(64))
  assert.equal(s.controller.find(key).revision, '1')
})

test('앱이 SIGKILL로 끝나도 서버 프로세스가 남지 않는다', { skip: process.platform === 'win32' }, async (t) => {
  const code = `
    import { spawn } from 'node:child_process'
    import { watchOrphan } from ${JSON.stringify(new URL('../main/llama.js', import.meta.url).href)}
    const child = spawn('sleep', ['60'], { stdio: 'ignore' })
    watchOrphan(child)
    console.log(child.pid)
    setInterval(() => {}, 1000)`
  const parent = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'pipe', 'inherit'] })
  t.after(() => parent.kill('SIGKILL'))
  const pid = Number(await new Promise((resolve) => parent.stdout.once('data', resolve)))
  const alive = () => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }
  assert.equal(alive(), true)
  parent.kill('SIGKILL')
  for (let i = 0; i < 100 && alive(); i++) await new Promise((resolve) => setTimeout(resolve, 50))
  assert.equal(alive(), false)
})
