import { WebError } from '../web/guard.js'

export async function tavilySearch(query, { net, signal, key }) {
  if (!key) throw new WebError('KEY')
  const response = await net.request('https://api.tavily.com/search', {
    method: 'POST',
    signal,
    hops: 0,
    timeoutMs: 15000,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({ query, max_results: 5, search_depth: 'basic' }),
  })
  if (response.status === 401 || response.status === 403) throw new WebError('KEY')
  if ([429, 432, 433].includes(response.status)) throw new WebError('LIMIT')
  if (response.status !== 200) throw new WebError('NETWORK')
  let data
  try {
    data = JSON.parse(response.body.toString('utf8'))
  } catch {
    throw new WebError('NETWORK')
  }
  return (data.results ?? []).map((r) => ({ url: r.url, title: String(r.title ?? ''), snippet: String(r.content ?? '') }))
}
