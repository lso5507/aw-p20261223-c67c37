// 이어받기 + SHA-256 확인 내려받기. 검증 전에는 `.part`이며, 확인을 통과해야 최종 이름이 된다.
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, open, rename, rm, stat, statfs } from 'node:fs/promises'
import path from 'node:path'

const SPACE_MARGIN = 200 * 1024 * 1024
const WRITE_BLOCK = 4 * 1024 * 1024

export class DownloadError extends Error {
  /** @param {'NET'|'DISK'|'CORRUPT'|'ABORT'} code */
  constructor(code, detail = {}) {
    super(code)
    this.code = code
    Object.assign(this, detail)
  }
}

export const sizeOf = async (file) => {
  try {
    return (await stat(file)).size
  } catch {
    return 0
  }
}

async function freeSpace(dir) {
  const info = await statfs(dir)
  return info.bavail * info.bsize
}

export async function sha256File(file, signal) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(file, { highWaterMark: 4 * 1024 * 1024 })) {
    if (signal?.aborted) throw new DownloadError('ABORT')
    hash.update(chunk)
  }
  return hash.digest('hex')
}

export async function downloadFile({
  url,
  dest,
  size,
  sha256,
  signal,
  onProgress = () => {},
  fetchImpl = fetch,
  freeBytes = freeSpace,
  stallMs = 30000,
}) {
  if ((await sizeOf(dest)) === size) return dest
  await mkdir(path.dirname(dest), { recursive: true })
  const part = `${dest}.part`
  let have = await sizeOf(part)
  if (have > size) {
    await rm(part, { force: true })
    have = 0
  }

  const shortfall = size - have + SPACE_MARGIN - (await freeBytes(path.dirname(dest)))
  if (have < size && shortfall > 0) throw new DownloadError('DISK', { shortfall })

  if (have < size) await fetchInto({ url, part, have, size, signal, onProgress, fetchImpl, stallMs })

  const got = await sizeOf(part)
  if (got < size) throw new DownloadError('NET', { received: got })
  onProgress({ phase: 'verifying', received: size, total: size })
  if (got > size || (await sha256File(part, signal)) !== sha256) {
    await rm(part, { force: true })
    throw new DownloadError('CORRUPT')
  }
  await rename(part, dest)
  return dest
}

async function fetchInto({ url, part, have, size, signal, onProgress, fetchImpl, stallMs }) {
  const stall = new AbortController()
  let timer
  const kick = () => {
    clearTimeout(timer)
    timer = setTimeout(() => stall.abort(), stallMs)
  }
  let file
  try {
    kick()
    const response = await fetchImpl(url, {
      headers: have > 0 ? { Range: `bytes=${have}-` } : {},
      signal: signal ? AbortSignal.any([signal, stall.signal]) : stall.signal,
    })
    if (response.status === 206) {
      const start = Number(/bytes (\d+)-/.exec(response.headers.get('content-range') ?? '')?.[1])
      if (start !== have) throw new DownloadError('NET', { received: have })
    } else if (response.status === 200) {
      have = 0 // 서버가 이어받기를 무시하면 처음부터 다시 쓴다.
    } else {
      if (response.status === 416) await rm(part, { force: true })
      throw new DownloadError('NET', { received: have, status: response.status })
    }
    file = await open(part, have > 0 ? 'a' : 'w')
    let received = have
    onProgress({ phase: 'downloading', received, total: size })
    // 조각(16~128KB)마다 쓰기를 기다리면 그때마다 수신이 멈춘다. 모아서 쓰고, 쓰는 동안에도 다음 조각을 받는다.
    let pending = []
    let buffered = 0
    let writing = Promise.resolve()
    const flush = async () => {
      await writing
      if (!buffered) return
      const block = Buffer.concat(pending, buffered)
      pending = []
      buffered = 0
      writing = file.writeFile(block)
      // 실패는 다음 flush에서 받는다. 그 전에 처리되지 않은 거부로 잡히지 않게 한다.
      writing.catch(() => {})
    }
    try {
      for await (const chunk of response.body) {
        kick()
        pending.push(chunk)
        buffered += chunk.length
        received += chunk.length
        onProgress({ phase: 'downloading', received, total: size })
        if (received > size) break
        if (buffered >= WRITE_BLOCK) await flush()
      }
    } finally {
      // 끊기거나 멈춰도 받은 만큼은 남겨야 이어받는다.
      await flush()
      await writing
    }
  } catch (error) {
    if (error instanceof DownloadError) throw error
    if (signal?.aborted) throw new DownloadError('ABORT')
    if (error.code === 'ENOSPC') throw new DownloadError('DISK', { shortfall: size - (await sizeOf(part)) })
    throw new DownloadError('NET', { received: await sizeOf(part), cause: error })
  } finally {
    clearTimeout(timer)
    await file?.close()
  }
  if (signal?.aborted) throw new DownloadError('ABORT')
}
