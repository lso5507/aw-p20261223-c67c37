// 페이지 한 쪽의 글을 읽는다. 네이버와 robots.txt가 금지한 주소는 재지정 결과까지 열지 않는다.
import { cleanText, decodeBody } from './decode.js'
import { isNaver, WebError } from './guard.js'
import { robotsAllows } from './robots.js'

const TYPES = /text\/html|application\/xhtml\+xml|text\/plain/i

export function pageReader(net, extract) {
  const robots = new Map()

  async function rulesOf(origin, signal) {
    if (robots.has(origin)) return robots.get(origin)
    let rules
    try {
      const response = await net.request(`${origin}/robots.txt`, {
        signal,
        maxBytes: 500 * 1024,
        allow: (url) => {
          if (isNaver(url)) throw new WebError('NOT_ALLOWED')
        },
      })
      // 없으면(4xx) 허용, 서버 오류면 금지로 본다.
      if (response.status >= 500) rules = null
      else rules = response.status === 200 ? decodeBody(response.body, response.headers['content-type']) : ''
    } catch (error) {
      if (error.code === 'ABORT' || error.code === 'BLOCKED') throw error
      throw new WebError('READ')
    }
    if (rules !== null) robots.set(origin, rules)
    return rules
  }

  /** @returns {Promise<{url:string, title:string, text:string}>} */
  return async function read(input, { signal, minChars = 300 } = {}) {
    const response = await net.request(input, {
      signal,
      types: TYPES,
      headers: { Accept: 'text/html,text/plain' },
      allow: async (url) => {
        if (isNaver(url)) throw new WebError('NOT_ALLOWED')
        const rules = await rulesOf(url.origin, signal)
        if (rules === null || !robotsAllows(rules, url.pathname + url.search)) throw new WebError('NOT_ALLOWED')
      },
    })
    if (response.status !== 200) throw new WebError('READ')
    const contentType = response.headers['content-type'] ?? ''
    const source = decodeBody(response.body, contentType)
    let page
    try {
      page = /text\/plain/i.test(contentType) ? { title: '', text: source } : await extract(source, signal)
    } catch {
      throw new WebError(signal?.aborted ? 'ABORT' : 'READ')
    }
    const text = cleanText(page.text)
    if (text.length < minChars) throw new WebError('READ')
    return { url: response.url, title: cleanText(page.title).replace(/\n/g, ' ').slice(0, 120), text }
  }
}
