// 답의 실행 기록·진행·자료 목록·실패 안내와 입력창 위의 주소 줄. docs/design/screens/chat-v4.html, chat-blocked-v4.html 이식.
import { useEffect, useState } from 'react'
import { ACTION_LABELS, problemOf, recordLines } from '../../../shared/search.js'
import { findUrls, MAX_URLS } from '../../../shared/urls.js'
import { LinkIcon } from './icons.jsx'
import { boxClass, quietButton } from './ui.js'

const note = 'text-body-sm font-body-sm text-on-surface-variant anywhere'

export function RecordLines({ record }) {
  const lines = recordLines(record)
  if (!lines.length) return null
  return (
    <div className={`flex flex-col gap-0.5 ${note}`}>
      {lines.map((line) => (
        <span key={line} data-record>{line}</span>
      ))}
    </div>
  )
}

export function progressText({ stage, query, pages }, seconds) {
  return {
    query: '검색어를 만드는 중',
    search: `'${query}' 검색 중`,
    pages: `페이지 ${pages}쪽 읽는 중`,
    url: '페이지 읽는 중',
    generate: `검색 결과를 읽는 중 · ${seconds}초`,
  }[stage]
}

export function Progress({ progress }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [])
  return <p role="status" className={`${note} tabular-nums`}>{progressText(progress, Math.max(0, Math.round((now - progress.since) / 1000)))}</p>
}

export function Sources({ sources, onOpen }) {
  if (!sources?.length) return null
  return (
    <div className="flex flex-col gap-1.5 pt-1">
      <h3 className={`${note} font-medium`}>답에 넣은 자료 {sources.length}건</h3>
      <ol className="flex flex-col border-t border-outline-variant/60">
        {sources.map((s, i) => (
          <li key={s.url} className="py-1.5 border-b border-outline-variant/60 flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 anywhere text-body-sm font-body-sm text-on-surface">{s.title}</span>
              <span className="text-body-sm font-body-sm text-on-surface-variant shrink-0">{s.body ? '본문' : '발췌만'}</span>
            </div>
            {/* 링크를 직접 열지 않는다. 메인이 저장된 http·https 주소만 기본 브라우저로 연다. */}
            <button className="text-left text-body-sm font-body-sm text-primary-container underline break-all" type="button" onClick={() => onOpen?.(i)}>{s.url}</button>
          </li>
        ))}
      </ol>
    </div>
  )
}

const action = 'px-3.5 py-2 rounded-lg text-body-sm font-body-sm transition-colors duration-150'
const actionMain = `${action} bg-primary text-on-primary font-medium hover:bg-primary-container`
const actionOther = `${action} border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low`

export function Problem({ problem, actions }) {
  const { message, actions: names } = problemOf(problem)
  return (
    <div role="alert" className="flex flex-col">
      <p className="text-body-md font-body-md text-on-surface">{message}</p>
      {actions && (
        <div className="flex flex-wrap gap-2 mt-3">
          {names.map((name) => (
            <button key={name} className={name === 'paste' ? actionMain : actionOther} type="button" onClick={() => actions(name)}>{ACTION_LABELS[name]}</button>
          ))}
        </div>
      )}
    </div>
  )
}

// 아주 긴 주소는 가운데를 줄인다.
const short = (url) => (url.length > 72 ? `${url.slice(0, 48)}…${url.slice(-20)}` : url)

export function UrlLine({ draft, skip, onSkip }) {
  const urls = findUrls(draft)
  if (!urls.length || skip) return null
  const read = urls.slice(0, MAX_URLS)
  return (
    <div data-urls className={`${boxClass} gap-2`}>
      <div className="flex items-start gap-2 min-w-0">
        <LinkIcon className="text-on-surface-variant mt-0.5" />
        <span className="min-w-0 text-body-sm font-body-sm text-on-surface-variant">
          이 주소의 페이지를 읽습니다: <span className="break-all" title={read.join('\n')}>{read.map(short).join(', ')}</span> · 그 사이트에 이 PC의 IP가 남습니다.
          {urls.length > MAX_URLS && <span className="block">주소는 {MAX_URLS}개까지 읽습니다.</span>}
        </span>
      </div>
      <button className={`${quietButton} shrink-0`} type="button" onClick={onSkip}>읽지 않기</button>
    </div>
  )
}
