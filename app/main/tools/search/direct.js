// 기본 검색: DuckDuckGo HTML 화면 1회. 막히면 그대로 알린다. 우회·자동 재시도·브라우저 흉내는 넣지 않는다.
import { cleanText, decodeBody } from '../web/decode.js'
import { WebError } from '../web/guard.js'

const ENDPOINT = 'https://html.duckduckgo.com/html/'
export const MIN_INTERVAL_MS = 5000

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
export const unescapeHtml = (text) =>
  text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, name) => {
    if (name[0] !== '#') return ENTITIES[name.toLowerCase()] ?? all
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : Number(name.slice(1))
    return code <= 0x10ffff ? String.fromCodePoint(code) : all
  })
export const plain = (html) => cleanText(unescapeHtml(String(html).replace(/<[^>]*>/g, ''))).replace(/\n/g, ' ')

/** 결과의 링크는 DuckDuckGo를 거치는 주소일 수 있다. 원래 주소를 꺼내고 광고는 버린다. */
function target(href) {
  try {
    let url = new URL(unescapeHtml(href), ENDPOINT)
    if (/(^|\.)duckduckgo\.com$/.test(url.hostname)) {
      const real = url.searchParams.get('uddg')
      if (!real) return null
      url = new URL(real)
      if (/(^|\.)duckduckgo\.com$/.test(url.hostname)) return null
    }
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null
  } catch {
    return null
  }
}

export function parseResults(html) {
  const results = []
  // 제목 링크에서 다음 제목 링크 앞까지가 결과 하나다.
  for (const part of html.split(/(?=<a[^>]*class="result__a")/).slice(1)) {
    const link = /^<a([^>]*)>([\s\S]*?)<\/a>/.exec(part)
    const url = link && target(/href="([^"]*)"/.exec(link[1])?.[1] ?? '')
    if (!url || results.some((r) => r.url === url)) continue
    const snippet = /class="result__snippet"[^>]*>([\s\S]*?)<\/(?:a|div|td)>/.exec(part)?.[1] ?? ''
    results.push({ url, title: plain(link[2]), snippet: plain(snippet) })
  }
  return results
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const abort = () => (clearTimeout(timer), reject(new WebError('ABORT')))
    const timer = setTimeout(() => (signal?.removeEventListener('abort', abort), resolve()), ms)
    signal?.addEventListener('abort', abort, { once: true })
  })

export function directSearch({ intervalMs = MIN_INTERVAL_MS } = {}) {
  let last = -Infinity
  return async (query, { net, signal }) => {
    const rest = last + intervalMs - performance.now()
    if (rest > 0) await wait(rest, signal)
    if (signal?.aborted) throw new WebError('ABORT')
    last = performance.now()
    const response = await net.request(`${ENDPOINT}?${new URLSearchParams({ q: query, kl: 'kr-kr' })}`, { signal, hops: 0, timeoutMs: 15000 })
    if (response.status !== 200) throw new WebError('BLOCKED')
    const html = decodeBody(response.body, response.headers['content-type'])
    if (/anomaly-modal|challenge-form|g-recaptcha/.test(html)) throw new WebError('BLOCKED')
    const results = parseResults(html)
    // 결과 없음 표시가 없는데 해석이 0건이면 막혔거나 화면 구조가 바뀐 것이다.
    if (!results.length) throw new WebError(/class="(no-results|result--no-result)/.test(html) ? 'EMPTY' : 'BLOCKED')
    return results
  }
}
