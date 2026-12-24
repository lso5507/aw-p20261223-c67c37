// 한국어 위키백과 API. 검색과 첫머리 글을 한 번에 받는다.
import { WebError } from '../web/guard.js'

export async function wikipediaSearch(query, { net, signal }) {
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search', gsrsearch: query, gsrlimit: '5',
    prop: 'extracts|info', exintro: '1', explaintext: '1', exlimit: '5', inprop: 'url',
  })
  const response = await net.request(`https://ko.wikipedia.org/w/api.php?${params}`, { signal, hops: 0, timeoutMs: 15000 })
  if (response.status === 429) throw new WebError('LIMIT')
  if (response.status !== 200) throw new WebError('NETWORK')
  let data
  try {
    data = JSON.parse(response.body.toString('utf8'))
  } catch {
    throw new WebError('NETWORK')
  }
  if (data.error) throw new WebError('NETWORK')
  return (data.query?.pages ?? [])
    .sort((a, b) => a.index - b.index)
    .map((p) => ({ url: p.fullurl, title: p.title, snippet: p.extract ?? '' }))
}
