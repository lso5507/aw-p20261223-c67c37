// 답의 실행 기록·진행·자료 목록·실패 안내와 입력창 위의 주소 줄. 최소 모양이며 v4 시안 이식 때 바꾼다.
import { useEffect, useState } from 'react'
import { ACTION_LABELS, problemOf, recordLines } from '../../../shared/search.js'
import { findUrls, MAX_URLS } from '../../../shared/urls.js'
import { secondaryButton } from './ui.js'

const note = 'text-body-sm font-body-sm text-on-surface-variant anywhere'

export function RecordLines({ record }) {
  return recordLines(record).map((line) => (
    <p key={line} data-record className={note}>{line}</p>
  ))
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
  return <p role="status" className={note}>{progressText(progress, Math.max(0, Math.round((now - progress.since) / 1000)))}</p>
}

export function Sources({ sources, onOpen }) {
  if (!sources?.length) return null
  return (
    <div className="pl-4 flex flex-col gap-1.5">
      <h3 className={note}>답에 넣은 자료 {sources.length}건</h3>
      <ol className="flex flex-col gap-1.5">
        {sources.map((s, i) => (
          <li key={s.url} className={note}>
            <span className="text-on-surface">{s.title}</span> · {s.body ? '본문' : '발췌만'}
            <button className="block text-left underline text-primary-container anywhere min-h-11" type="button" onClick={() => onOpen?.(i)}>{s.url}</button>
          </li>
        ))}
      </ol>
    </div>
  )
}

export function Problem({ problem, actions }) {
  const { message, actions: names } = problemOf(problem)
  return (
    <div role="alert" className="pl-4 flex flex-col items-start gap-2">
      <p className="text-body-sm font-body-sm text-tertiary">{message}</p>
      {actions && (
        <div className="flex flex-wrap gap-2">
          {names.map((name) => (
            <button key={name} className={secondaryButton} type="button" onClick={() => actions(name)}>{ACTION_LABELS[name]}</button>
          ))}
        </div>
      )}
    </div>
  )
}

export function UrlLine({ draft, skip, onSkip }) {
  const urls = findUrls(draft)
  if (!urls.length || skip) return null
  return (
    <div data-urls className="flex flex-wrap items-center gap-2 text-body-sm font-body-sm text-on-surface-variant">
      <span className="min-w-0 anywhere">이 주소의 페이지를 읽습니다: {urls.slice(0, MAX_URLS).join(', ')} · 그 사이트에 이 PC의 IP가 남습니다.</span>
      {urls.length > MAX_URLS && <span>주소는 {MAX_URLS}개까지 읽습니다.</span>}
      <button className={secondaryButton} type="button" onClick={onSkip}>읽지 않기</button>
    </div>
  )
}
