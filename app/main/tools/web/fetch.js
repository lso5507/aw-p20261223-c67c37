// 외부로 나가는 요청은 전부 여기를 지난다(모델 내려받기 제외). 접속하는 순간의 DNS 결과를 검사하고,
// 재지정은 직접 따라가며 매번 다시 검사한다. 쿠키·Referer를 보내지 않고 자동 재시도도 없다.
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import zlib from 'node:zlib'
import { checkUrl, publicIp, WebError } from './guard.js'

export const USER_AGENT = 'Maldongmu'
export const MAX_BYTES = 2 * 1024 * 1024
export const TIMEOUT_MS = 8000
const HOPS = 4

/** 접속 직전의 DNS 결과 중 하나라도 공인 주소가 아니면 붙지 않는다. */
export const guardedLookup =
  (resolve = dns.lookup, isPublic = publicIp) =>
  (host, options, done) =>
    resolve(host, { ...options, all: true }, (error, addresses) => {
      if (error) return done(error)
      if (!addresses.length || addresses.some((a) => !isPublic(a.address))) return done(new WebError('BLOCKED'))
      if (options.all) done(null, addresses)
      else done(null, addresses[0].address, addresses[0].family)
    })

const socketOpen = (lookup) => (url, { method, headers, body, signal, family }) =>
  new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).request(url, { method, headers, signal, lookup, family, agent: false }, resolve)
    request.on('error', reject)
    request.end(body)
  })

const DECODERS = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress, deflate: zlib.createInflate }

/** 압축을 푼 크기가 limit를 넘으면 거기서 끊는다. */
async function readBody(response, limit) {
  const decoder = DECODERS[response.headers['content-encoding']]?.()
  let stream = response
  if (decoder) {
    response.on('error', (error) => decoder.destroy(error))
    stream = response.pipe(decoder)
  }
  const chunks = []
  let size = 0
  for await (const chunk of stream) {
    chunks.push(chunk)
    size += chunk.length
    if (size >= limit) break
  }
  response.destroy()
  return Buffer.concat(chunks).subarray(0, limit)
}

/**
 * @param open 한 번의 요청. (url, {method, headers, body, signal, family}) -> IncomingMessage 모양. 검사에서 바꿔 넣는다.
 */
export function createNet({ lookup, isPublic = publicIp, ports, open = socketOpen(guardedLookup(lookup, isPublic)) } = {}) {
  /**
   * @param allow 재지정을 포함해 요청마다 먼저 부른다. 막으려면 WebError를 던진다.
   * @returns {Promise<{status:number, url:string, headers:object, body:Buffer}>}
   */
  async function request(input, { method = 'GET', headers = {}, body, signal, allow, hops = HOPS, types, family, maxBytes = MAX_BYTES, timeoutMs = TIMEOUT_MS } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs)
    const both = signal ? AbortSignal.any([signal, timeout]) : timeout
    let url = checkUrl(input, { isPublic, ports })
    try {
      for (let hop = 0; ; hop++) {
        await allow?.(url)
        both.throwIfAborted()
        const response = await open(url, {
          method,
          body,
          signal: both,
          family,
          headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'ko-KR,ko;q=0.9', 'Accept-Encoding': 'gzip, br, deflate', ...headers },
        })
        const { statusCode: status } = response
        const location = response.headers.location
        if (hops && status >= 300 && status < 400 && location) {
          response.destroy()
          if (hop >= hops) throw new WebError('READ')
          url = checkUrl(new URL(location, url), { isPublic, ports })
          continue
        }
        if (types && status === 200 && !types.test(response.headers['content-type'] ?? '')) {
          response.destroy()
          throw new WebError('TYPE')
        }
        return { status, url: url.href, headers: response.headers, body: await readBody(response, maxBytes) }
      }
    } catch (error) {
      if (signal?.aborted) throw new WebError('ABORT')
      if (timeout.aborted) throw new WebError('TIMEOUT')
      if (error instanceof WebError) throw error
      // 중단 신호로 감싼 오류 안에 원래 이유가 있을 수 있다.
      if (error.cause instanceof WebError) throw error.cause
      throw new WebError('NETWORK')
    }
  }
  return { request }
}
