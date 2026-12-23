import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { downloadFile, sizeOf } from '../main/download.js'

const data = randomBytes(1 << 20)
const sha256 = createHash('sha256').update(data).digest('hex')
let server, url, dir, mode, ranges

before(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), '한글 내려받기 '))
  server = createServer((req, res) => {
    const range = req.headers.range
    ranges.push(range ?? null)
    const start = range && mode !== 'no-range' ? Number(/\d+/.exec(range)[0]) : 0
    const body = data.subarray(start)
    res.writeHead(start ? 206 : 200, {
      'Content-Length': body.length,
      ...(start && { 'Content-Range': `bytes ${start}-${data.length - 1}/${data.length}` }),
    })
    if (mode === 'cut') res.write(body.subarray(0, 300000), () => res.destroy())
    else if (mode === 'hang') res.write(body.subarray(0, 300000))
    else res.end(body)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  url = `http://127.0.0.1:${server.address().port}/m.gguf`
})
after(async () => {
  server.closeAllConnections()
  server.close()
  await rm(dir, { recursive: true, force: true })
})

const get = (name, extra = {}) => {
  const dest = path.join(dir, name)
  return { dest, run: () => downloadFile({ url, dest, size: data.length, sha256, ...extra }) }
}

test('끊기면 받은 부분을 남기고 이어 받는다', async () => {
  ranges = []
  const { dest, run } = get('a')
  mode = 'cut'
  await assert.rejects(run(), { code: 'NET' })
  const have = await sizeOf(`${dest}.part`)
  assert.ok(have > 0 && have < data.length)
  assert.equal(existsSync(dest), false)
  mode = 'ok'
  await run()
  assert.equal(ranges.at(-1), `bytes=${have}-`)
  assert.deepEqual(await readFile(dest), data)
})

test('서버가 이어받기를 무시하면 처음부터 받는다', async () => {
  ranges = []
  const { dest, run } = get('b')
  await writeFile(`${dest}.part`, data.subarray(0, 1000))
  mode = 'no-range'
  await run()
  assert.deepEqual(await readFile(dest), data)
})

test('해시가 다르면 지우고 쓰지 않는다', async () => {
  ranges = []
  mode = 'ok'
  const { dest, run } = get('c', { sha256: '0'.repeat(64) })
  await assert.rejects(run(), { code: 'CORRUPT' })
  assert.equal(existsSync(dest), false)
  assert.equal(existsSync(`${dest}.part`), false)
})

test('공간이 부족하면 받기 전에 알린다', async () => {
  ranges = []
  const { run } = get('d', { freeBytes: async () => 0 })
  await assert.rejects(run(), (e) => e.code === 'DISK' && e.shortfall > data.length)
  assert.equal(ranges.length, 0)
})

test('일시정지하면 받은 부분이 남는다', async () => {
  ranges = []
  mode = 'hang'
  const abort = new AbortController()
  const { dest, run } = get('e', {
    signal: abort.signal,
    onProgress: ({ received }) => received >= 300000 && setTimeout(() => abort.abort(), 50),
  })
  await assert.rejects(run(), { code: 'ABORT' })
  assert.equal(await sizeOf(`${dest}.part`), 300000)
})

test('응답이 멈추면 연결 끊김으로 본다', async () => {
  ranges = []
  mode = 'hang'
  const { run } = get('f', { stallMs: 200 })
  await assert.rejects(run(), { code: 'NET' })
})
