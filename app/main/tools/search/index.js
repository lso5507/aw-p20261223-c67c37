// 고른 제공자 하나로 한 번 검색한다. 실패해도 다른 제공자로 넘기지 않는다.
import { WebError } from '../web/guard.js'
import { directSearch } from './direct.js'
import { exaSearch } from './exa.js'
import { tavilySearch } from './tavily.js'
import { wikipediaSearch } from './wikipedia.js'

export function createSearch(options) {
  const providers = { direct: directSearch(options), tavily: tavilySearch, exa: exaSearch, wikipedia: wikipediaSearch }
  return async (provider, query, context) => {
    if (!Object.hasOwn(providers, provider)) throw new WebError('NETWORK')
    const found = await providers[provider](query, context)
    const results = found.filter((r) => /^https?:\/\//i.test(r.url ?? '')).slice(0, 5)
    if (!results.length) throw new WebError('EMPTY')
    return results
  }
}
