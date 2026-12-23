// 내려받기 속도를 경로별로 잰다. 큰 파일 전체가 아니라 앞부분(기본 200MB, 경로당 최대 30초)만 받는다.
// 사용: node scripts/bench-download.mjs            (Node의 fetch)
//       npx electron scripts/bench-download.mjs    (앱이 실제로 쓰는 Electron net.fetch)
// 느린 곳을 가른다: "받기만"이 느리면 수신 자체, "받기만"은 빠른데 저장이 느리면 파일 쓰기가 원인이다.
// 앱 내려받기가 기준(10MB/s와 curl의 1/4 중 낮은 값)보다 느리면 종료 코드 1.
import { execFile } from 'node:child_process'
import { mkdtemp, open, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import { downloadFile } from '../main/download.js'
import { findModel } from '../shared/catalog.js'

const LIMIT = Number(process.env.BENCH_MB ?? 200) * 1e6
const SECONDS = Number(process.env.BENCH_SECONDS ?? 30)
const model = findModel('gemma4-e2b')

/** read(signal, report)가 limit까지 받거나 시간이 다 되면 끊고 속도를 돌려준다. */
async function measure(name, read) {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), SECONDS * 1000)
  let bytes = 0
  let start = 0
  let end = 0
  let failed = ''
  try {
    await read(abort.signal, (received) => {
      start ||= performance.now()
      end = performance.now()
      bytes = received
      if (received >= LIMIT) abort.abort()
    })
  } catch (error) {
    if (!abort.signal.aborted) failed = `${error.code ?? ''} ${error.message}`.trim()
  } finally {
    clearTimeout(timer)
  }
  if (abort.signal.aborted) end = performance.now()
  const speed = start && end > start ? bytes / 1e6 / ((end - start) / 1000) : 0
  console.log(`${name}: ${speed.toFixed(1)}MB/s (${(bytes / 1e6).toFixed(0)}MB)${failed && ` 실패: ${failed}`}`)
  return speed
}

const drain = (fetchImpl) => async (signal, report) => {
  const response = await fetchImpl(model.url, { headers: { Range: `bytes=0-${LIMIT - 1}` }, signal })
  let received = 0
  for await (const chunk of response.body) report((received += chunk.length))
}

/** 비교 기준: 고치기 전처럼 조각마다 쓰기를 기다린다. */
const perChunk = (fetchImpl, file) => async (signal, report) => {
  const response = await fetchImpl(model.url, { headers: { Range: `bytes=0-${LIMIT - 1}` }, signal })
  const out = await open(file, 'w')
  try {
    let received = 0
    for await (const chunk of response.body) {
      await out.write(chunk)
      report((received += chunk.length))
    }
  } finally {
    await out.close()
  }
}

const appDownloader = (fetchImpl, dest) => (signal, report) =>
  downloadFile({ url: model.url, dest, size: model.size, sha256: model.sha256, signal, fetchImpl, freeBytes: async () => Infinity, onProgress: ({ received }) => report(received) })

async function curl(file) {
  const args = ['-sSL', '--max-time', String(SECONDS), '-r', `0-${LIMIT - 1}`, '-o', file, '-w', '%{speed_download} %{size_download}', model.url]
  // 시간 초과(28)로 끝나도 그때까지의 속도는 나온다.
  const out = await promisify(execFile)(process.platform === 'win32' ? 'curl.exe' : 'curl', args).catch((e) => e)
  const [speed = 0, bytes = 0] = String(out.stdout ?? '').trim().split(' ').map(Number)
  console.log(`curl: ${(speed / 1e6).toFixed(1)}MB/s (${(bytes / 1e6).toFixed(0)}MB)`)
  return speed / 1e6
}

async function main() {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'bench-'))
  let fetchImpl = fetch
  let label = 'Node fetch'
  if (process.versions.electron) {
    const { net } = await import('electron')
    fetchImpl = (url, init) => net.fetch(url, init)
    label = 'Electron net.fetch'
  }
  try {
    const reference = await curl(path.join(dir, 'curl'))
    await measure(`${label} 받기만`, drain(fetchImpl))
    await measure(`${label} 조각마다 쓰기`, perChunk(fetchImpl, path.join(dir, 'chunk')))
    const speed = await measure(`${label} 앱 내려받기`, appDownloader(fetchImpl, path.join(dir, 'app')))
    const floor = Math.min(10, reference / 4)
    if (speed < floor) {
      console.log(`::warning::${label} 앱 내려받기 ${speed.toFixed(1)}MB/s가 기준 ${floor.toFixed(1)}MB/s보다 느립니다.`)
      return 1
    }
    return 0
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

if (process.versions.electron) {
  const { app } = await import('electron')
  app.whenReady().then(main).then((code) => app.exit(code), (error) => (console.error(error), app.exit(1)))
} else {
  process.exit(await main())
}
