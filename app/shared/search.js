// 검색 도구와 화면·저장 파일이 함께 쓰는 문구.
export const PROVIDERS = ['direct', 'tavily', 'exa', 'wikipedia']
export const DEFAULT_PROVIDER = 'direct'
export const PROVIDER_NAMES = { direct: 'DuckDuckGo', tavily: 'Tavily', exa: 'Exa', wikipedia: '위키백과' }

export const searchHint = (provider) =>
  provider === 'direct' || !PROVIDER_NAMES[provider]
    ? '검색어는 DuckDuckGo로 나가고, 열어 본 사이트에 이 PC의 IP가 남습니다'
    : `검색어가 ${PROVIDER_NAMES[provider]}로 나갑니다`

/** 답 위의 실행 기록. 실제 실행값만 쓴다. */
export function recordLines(record) {
  if (!record) return []
  const lines = []
  const { file, search, url, sources = [] } = record
  if (file) lines.push(`${file.name} ${file.section}/${file.sections} 구간을 읽고 답함`)
  const bodies = sources.filter((s) => s.body).length
  if (search) {
    const head = `${PROVIDER_NAMES[search.provider]}에서 '${search.query}' 검색 · 결과 ${search.count}건`
    lines.push(search.provider === 'direct' ? `${head} · ${bodies ? `본문 ${bodies}쪽 읽음` : '발췌만 읽음'}` : head)
  }
  if (url) lines.push(`붙인 주소 ${bodies}쪽을 읽고 답함`)
  return lines
}

const SEARCH_AGAIN = ['retry', 'noweb']
const PROBLEMS = {
  search: {
    BLOCKED: ['검색이 막혔습니다. 주소를 붙여 넣어 그 페이지를 읽거나, 다른 검색 도구를 골라 주세요.', ['paste', 'settings', 'noweb']],
    KEY: ['Tavily 키를 확인해 주세요.', ['settings']],
    LIMIT: ['검색 한도를 다 썼습니다. 잠시 뒤 다시 하거나 다른 검색 도구를 고르세요.', ['settings', 'noweb', 'retry']],
    NETWORK: ['검색하지 못했습니다. 인터넷을 확인해 주세요.', SEARCH_AGAIN],
    EMPTY: ['검색 결과가 없습니다.', SEARCH_AGAIN],
    STOPPED: ['검색을 멈췄습니다.', SEARCH_AGAIN],
  },
  url: {
    NOT_ALLOWED: ['이 사이트는 앱이 읽지 않습니다. 필요한 글을 복사해 질문에 붙여 주세요.', ['noweb']],
    BLOCKED: ['열 수 없는 주소입니다. 인터넷에 공개된 http·https 주소만 읽습니다.', ['noweb']],
    READ: ['페이지의 글을 읽지 못했습니다. 로그인이나 화면 스크립트가 필요한 곳일 수 있습니다.', ['reread', 'noweb']],
    STOPPED: ['페이지 읽기를 멈췄습니다.', ['reread', 'noweb']],
  },
}
export const ACTION_LABELS = { paste: '주소 붙여 읽기', settings: '검색 도구 고르기', noweb: '검색 없이 답 받기', retry: '다시 검색', reread: '다시 읽기' }

/** problem = {kind:'search'|'url', code} */
export function problemOf({ kind, code }) {
  const [message, actions] = PROBLEMS[kind]?.[code] ?? PROBLEMS[kind === 'url' ? 'url' : 'search'][kind === 'url' ? 'READ' : 'NETWORK']
  return { message, actions }
}
