// Exa의 키 없는 MCP 창구. 초기화 뒤 도구를 한 번 부른다. 응답은 `Title:/URL:` 글 덩어리다.
import { WebError } from '../web/guard.js'

const ENDPOINT = 'https://mcp.exa.ai/mcp'

/** JSON 또는 SSE 응답에서 해당 id의 메시지를 찾는다. */
export function rpcMessage(body, id) {
  const lines = body.startsWith('{') ? [body] : body.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5))
  for (const line of lines) {
    try {
      const message = JSON.parse(line)
      if (message.id === id) return message
    } catch {
      // 다른 줄
    }
  }
  return null
}

export function parseExa(text) {
  return String(text)
    .split(/^(?=Title: )/m)
    .map((part) => ({
      title: /^Title: (.*)$/m.exec(part)?.[1].trim() ?? '',
      url: /^URL: (\S+)$/m.exec(part)?.[1] ?? '',
      snippet: (/^(?:Highlights|Text):[ \t]*\n?([\s\S]*)/m.exec(part)?.[1] ?? '').replace(/\n---\s*$/, '').trim(),
    }))
    .filter((r) => r.url)
}

export async function exaSearch(query, { net, signal }) {
  let session
  const post = async (message) => {
    const response = await net.request(ENDPOINT, {
      method: 'POST',
      signal,
      hops: 0,
      family: 4,
      timeoutMs: 15000,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(session && { 'Mcp-Session-Id': session }) },
      body: JSON.stringify({ jsonrpc: '2.0', ...message }),
    })
    if (response.status === 429) throw new WebError('LIMIT')
    if (response.status < 200 || response.status >= 300) throw new WebError('NETWORK')
    session = response.headers['mcp-session-id'] ?? session
    return response.body.toString('utf8')
  }
  const hello = await post({ id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'Maldongmu', version: '1' } } })
  if (!rpcMessage(hello, 1)?.result) throw new WebError('NETWORK')
  await post({ method: 'notifications/initialized' })
  const reply = rpcMessage(await post({ id: 2, method: 'tools/call', params: { name: 'web_search_exa', arguments: { query, numResults: 5 } } }), 2)
  const text = reply?.result?.content?.map((c) => c.text ?? '').join('\n') ?? ''
  if (!reply?.result || reply.result.isError) throw new WebError(/429|rate limit/i.test(text + (reply?.error?.message ?? '')) ? 'LIMIT' : 'NETWORK')
  return parseExa(text)
}
