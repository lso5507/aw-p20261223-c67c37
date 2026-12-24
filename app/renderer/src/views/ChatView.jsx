// S2 대화. docs/design/screens/chat.html, chat-empty.html 이식. 값은 모두 props로 받는다.
// 처리기(onGrade, onResults 등)가 없는 부분은 그리지 않는다. 1024px 미만에서는 좌우 막대를 접고 상단 막대를 쓴다.
import { useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { speedLine, tpsLabel } from '../../../shared/format.js'
import { isSendKey } from '../../../shared/ime.js'
import { searchHint } from '../../../shared/search.js'
import { Problem, Progress, RecordLines, Sources, UrlLine } from './WebParts.jsx'
import FileRow from './FileRow.jsx'
import { AddIcon, AttachIcon, GlobeIcon, ResultsIcon, SettingsIcon } from './icons.jsx'
import { secondaryButton } from './ui.js'

// 답 속의 링크와 그림은 외부 접속을 만들지 않도록 글자로만 보인다.
const components = {
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => <span>{alt}</span>,
}

export const EXAMPLES = [
  ['일상 대화', '오늘 너무 피곤한데 저녁 뭐 먹지?'],
  ['고민 상담', '친구랑 다퉜는데 먼저 연락할까?'],
  ['메일 쓰기', '팀장님께 휴가 요청 메일 써 줘'],
  ['설명 부탁', '금리가 오르면 왜 집값이 떨어져?'],
  ['맞춤법', "'되'랑 '돼'는 어떻게 구분해?"],
  ['이어 묻기', '그럼 더 짧게 말해 줘'],
]

const toolButton = 'px-3 py-1 rounded-lg border bg-surface-container-lowest text-body-sm font-body-sm flex items-center gap-1.5 hover:bg-surface-container-low transition-colors duration-150'
const sideHead = 'text-body-sm font-body-sm text-on-surface-variant font-medium'
const statCard = 'bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col gap-1'

export default function ChatView(props) {
  const { messages, draft, onDraft, onSend, onStop, onNewChat, onModels, onResults, onInfo, ready, writing, notice, file, onPickFile, onDropFile, search, onToggleSearch, skipUrls, onSkipUrls, preparing, scrollRef, onScroll, inputRef, grades, speed, showChips, pending } = props
  // 검색어를 만들거나 확인받는 동안에는 질문이 아직 대화에 없다.
  const empty = !messages.length && !preparing && !pending
  const [listOpen, setListOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const reading = Boolean(file?.reading)

  const addExample = (text) => {
    onDraft(draft.trim() ? `${draft.trimEnd()} ${text}` : text)
    inputRef?.current?.focus()
  }

  return (
    <div
      className="bg-surface text-on-surface h-screen w-screen overflow-hidden flex flex-col lg:flex-row"
      onDragOver={(e) => {
        // 파일을 놓아도 창이 그 파일로 넘어가지 않게 한다.
        if (!onDropFile || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (e.dataTransfer.files[0]) onDropFile?.(e.dataTransfer.files[0])
      }}
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-3 z-40 grid place-items-center rounded-xl border-2 border-dashed border-primary-container bg-surface-container-lowest/90 text-body-md font-body-md text-primary">
          여기에 놓으면 이 대화에 붙입니다
        </div>
      )}
      <LeftSidebar {...props} />
      <header className="lg:hidden shrink-0 flex items-center gap-2 px-4 py-2 bg-surface-container-low border-b border-outline-variant">
        <div className="mr-auto min-w-0">
          <Status {...props} />
        </div>
        {props.conversations?.length > 0 && (
          <button className={`${secondaryButton} shrink-0`} type="button" aria-expanded={listOpen} onClick={() => setListOpen(!listOpen)}>목록</button>
        )}
        <button className={`${secondaryButton} shrink-0`} type="button" onClick={onNewChat} disabled={empty}>새 대화</button>
        {onResults && <button className={`${secondaryButton} shrink-0`} type="button" onClick={onResults}>결과</button>}
        <button className={`${secondaryButton} shrink-0`} type="button" onClick={onInfo ?? onModels}>모델·정보</button>
      </header>
      {listOpen && (
        <div className="lg:hidden shrink-0 max-h-[40vh] overflow-y-auto px-2 py-2 bg-surface-container-low border-b border-outline-variant">
          <Conversations
            {...props}
            onSelect={(id) => {
              setListOpen(false)
              props.onSelect?.(id)
            }}
          />
        </div>
      )}

      <main className="flex-1 min-w-0 min-h-0 bg-surface-container-lowest lg:h-screen flex flex-col justify-between overflow-hidden">
        <div className="max-w-[760px] w-full mx-auto h-full min-h-0 flex flex-col justify-between px-8 py-6 [@media(max-height:700px)]:py-3">
          {empty ? (
            <div
              className="flex-1 min-h-0 flex flex-col items-center rounded-xl my-4 px-6 py-8 overflow-y-auto [@media(max-height:700px)]:my-0 [@media(max-height:700px)]:mb-3 [@media(max-height:700px)]:py-2"
              style={{
                justifyContent: 'safe center',
                backgroundImage: 'linear-gradient(to right, rgba(31, 107, 79, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(31, 107, 79, 0.08) 1px, transparent 1px)',
                backgroundSize: '28px 28px',
              }}
            >
              <div className="w-full max-w-[560px] flex flex-col items-center gap-6 [@media(max-height:700px)]:gap-3">
                <h2 className="font-headline-lg text-headline-lg text-on-surface text-center">평소 말투로 물어보세요</h2>
                <div className="grid grid-cols-2 gap-3 w-full [@media(max-height:700px)]:gap-2">
                  {EXAMPLES.map(([, text]) => (
                    <button key={text} className="bg-surface-container-lowest border border-outline-variant rounded-lg p-3.5 [@media(max-height:700px)]:py-2 text-left text-body-sm font-body-sm text-on-surface hover:bg-surface-container hover:border-outline transition-colors duration-150" type="button" onClick={() => addExample(text)}>
                      {text}
                    </button>
                  ))}
                </div>
                <p className="text-body-sm font-body-sm text-on-surface-variant text-center">누르면 입력창에 들어갑니다. 보내기는 직접 눌러 주세요.</p>
              </div>
            </div>
          ) : (
            <div ref={scrollRef} onScroll={onScroll} className="flex-1 min-h-0 flex flex-col gap-6 overflow-y-auto pr-1">
              {messages.map((m, i) =>
                m.role === 'user' ? (
                  <Question key={m.id} text={m.content} />
                ) : (
                  <Answer key={m.id} message={m} last={i === messages.length - 1} {...props} />
                ),
              )}
              {pending && <Question text={pending} />}
              {preparing && (
                <div className="shrink-0 border-l-2 border-primary-container pl-4">
                  <p role="status" className="text-body-sm font-body-sm text-on-surface-variant">검색어를 만드는 중</p>
                </div>
              )}
            </div>
          )}

          <div className="pt-4 [@media(max-height:700px)]:pt-2 border-t border-outline-variant/60 flex flex-col gap-2 shrink-0">
            {notice}
            <FileRow {...props} />
            {onSkipUrls && <UrlLine draft={draft} skip={skipUrls} onSkip={onSkipUrls} />}
            <div className="flex items-end gap-3">
              <textarea
                ref={inputRef}
                className="flex-1 min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-4 py-3 text-body-md font-body-md text-on-surface placeholder:text-on-surface-variant/70 focus:outline-none focus:border-primary-container resize-none"
                aria-label="메시지"
                placeholder="평소 말투로 물어보세요"
                title="줄바꿈은 Shift+Enter"
                rows={2}
                value={draft}
                onChange={(e) => onDraft(e.target.value)}
                onKeyDown={(e) => {
                  // 조합 중 Enter는 기본 동작(글자 확정)에 맡긴다.
                  if (!isSendKey(e)) return
                  e.preventDefault()
                  onSend()
                }}
              />
              {writing || preparing ? (
                <button className="h-[46px] px-5 rounded-lg border border-outline-variant bg-surface-container-lowest text-on-surface text-body-md font-body-md hover:bg-surface-container-low transition-colors duration-150 shrink-0" type="button" onClick={onStop}>
                  답 멈추기
                </button>
              ) : (
                <button className="h-[46px] px-5 rounded-lg bg-primary-container text-on-primary text-body-md font-body-md hover:bg-primary transition-colors duration-150 shrink-0" type="button" onClick={onSend} disabled={!ready || reading}>
                  보내기
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5 flex-wrap">
              {onPickFile && (
                <button className={`${toolButton} border-outline-variant text-on-surface`} type="button" onClick={onPickFile}>
                  <AttachIcon />
                  <span>파일 붙이기</span>
                </button>
              )}
              {onToggleSearch && (
                <button className={`${toolButton} ${search.on ? 'border-primary-container text-primary-container' : 'border-outline-variant text-on-surface'}`} type="button" aria-pressed={search.on} onClick={onToggleSearch}>
                  <GlobeIcon />
                  <span>웹 검색 {search.on ? '켬' : '끔'}</span>
                </button>
              )}
              {search?.on && <span className="min-w-0 text-body-sm font-body-sm text-on-surface-variant">{searchHint(search.provider)}</span>}
            </div>
            <p className="text-body-sm font-body-sm text-on-surface-variant">AI가 만든 답이라 틀릴 수 있습니다.</p>
          </div>
        </div>
      </main>

      <aside className="hidden lg:flex w-[280px] shrink-0 border-l border-outline-variant bg-surface-container-low h-screen overflow-y-auto p-6 flex-col gap-8 [&>section+section]:pt-6 [&>section+section]:border-t [&>section+section]:border-outline-variant">
        {grades && (
          <section className="flex flex-col gap-3">
            <h2 className={sideHead}>이번 채점</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className={`${statCard} p-3`}>
                <span className="font-headline-lg text-headline-lg text-primary-container">○ {grades.good}</span>
                <span className="text-body-sm font-body-sm text-on-surface-variant">괜찮음</span>
              </div>
              <div className={`${statCard} p-3`}>
                <span className="font-headline-lg text-headline-lg text-tertiary">/ {grades.bad}</span>
                <span className="text-body-sm font-body-sm text-on-surface-variant">별로</span>
              </div>
            </div>
          </section>
        )}
        <section className="flex flex-col gap-2">
          <h2 className={sideHead}>평균 속도</h2>
          <div className={`${statCard} p-3.5`}>
            <span className="text-body-md font-body-md text-on-surface font-medium tabular-nums">{tpsLabel(speed?.tps)}</span>
            <span className="text-body-sm font-body-sm text-on-surface-variant tabular-nums">
              {Number.isFinite(speed?.firstMs) ? `평균 첫 글자 ${(speed.firstMs / 1000).toFixed(1)}초` : '-'}
            </span>
          </div>
        </section>
        {(showChips ?? !empty) && (
          <section className="flex flex-col gap-3">
            <h2 className={sideHead}>예시 질문</h2>
            <div className="flex flex-wrap gap-2">
              {EXAMPLES.map(([label, text]) => (
                <button key={label} className="px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-body-sm font-body-sm text-on-surface hover:bg-surface-container hover:border-outline transition-colors duration-150" type="button" onClick={() => addExample(text)}>
                  {label}
                </button>
              ))}
            </div>
          </section>
        )}
      </aside>
    </div>
  )
}

function Question({ text }) {
  return (
    <div data-mine className="flex justify-end">
      <div className="bg-surface-container-low text-on-surface text-body-md font-body-md rounded-xl px-4 py-3 max-w-[80%] border border-outline-variant/50 whitespace-pre-wrap anywhere">{text}</div>
    </div>
  )
}

function Status({ modelName, engine, seconds }) {
  const dot = { ready: 'bg-primary-container', error: 'bg-tertiary' }[engine.status] ?? 'border border-outline'
  const text = {
    loading: `${modelName} · 여는 중 ${seconds}초`,
    ready: `${modelName} · 준비됨`,
    error: `${modelName} · ${engine.crashed ? '멈춤' : '열기 실패'}`,
  }[engine.status]
  return (
    <div className="flex items-center gap-2 text-body-sm font-body-sm text-on-surface-variant min-w-0">
      <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${dot}`} />
      <span role="status" className="truncate" title={engine.device}>{text ?? '모델을 골라 주세요'}</span>
    </div>
  )
}

function Conversations({ conversations = [], activeId, onSelect }) {
  return (
    <nav aria-label="대화 목록" className="flex flex-col gap-1 min-h-0 overflow-y-auto">
      {conversations.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-current={c.id === activeId ? 'page' : undefined}
          onClick={() => onSelect?.(c.id)}
          className={`shrink-0 text-left py-2.5 pr-3 text-body-md font-body-md pl-3 hover:bg-surface-container transition-colors duration-150 rounded-r-lg truncate ${
            c.id === activeId ? 'text-primary font-bold border-l-2 border-primary' : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          {c.title}
        </button>
      ))}
    </nav>
  )
}

function LeftSidebar(props) {
  const { onNewChat, onResults, onModels, onInfo } = props
  const bottomLink = 'w-full text-left py-2 px-3 rounded-lg text-body-sm font-body-sm text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-150 flex items-center gap-2.5'
  return (
    <aside className="hidden lg:flex bg-surface-container-low border-r border-outline-variant flex-col justify-between h-screen w-[280px] p-4 shrink-0">
      <div className="flex flex-col gap-6 min-h-0">
        <div className="px-2 pt-2 flex flex-col gap-1.5">
          <h1 className="text-headline-lg font-headline-lg text-on-surface">말동무</h1>
          <Status {...props} />
        </div>
        <button className="w-full shrink-0 py-2.5 px-4 rounded-lg bg-primary-container text-on-primary text-body-md font-body-md flex items-center justify-center gap-2 hover:bg-primary transition-colors duration-150" type="button" onClick={onNewChat}>
          <AddIcon />
          <span>새 대화</span>
        </button>
        <Conversations {...props} />
      </div>
      <div className="flex flex-col gap-1 pt-4 border-t border-outline-variant">
        {onResults && (
          <button className={bottomLink} type="button" onClick={onResults}>
            <ResultsIcon />
            <span>결과 보기</span>
          </button>
        )}
        <button className={bottomLink} type="button" onClick={onInfo ?? onModels}>
          <SettingsIcon />
          <span>모델·정보</span>
        </button>
      </div>
    </aside>
  )
}

const gradeBase = 'px-3 py-1 rounded-lg border text-body-sm font-body-sm flex items-center gap-1.5 transition-colors duration-150'
const gradeOff = 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low'
const GRADES = [
  { key: 'good', label: '괜찮음', on: 'border-primary-container bg-primary-fixed/40 text-primary', stroke: 'stroke-primary-container', d: 'M8.5 2.2C4.8 2.1 2.2 4.9 2.3 8.2C2.4 11.6 5.1 13.8 8.3 13.7C11.7 13.6 14.0 10.9 13.8 7.7C13.6 4.7 11.2 2.5 8.2 2.4' },
  { key: 'bad', label: '별로', on: 'border-tertiary bg-tertiary-fixed/40 text-tertiary', stroke: 'stroke-tertiary', d: 'M12.5 3L3.5 13' },
]

function Answer({ message: m, last, onGrade, onRetry, onProblem, onOpenSource, ready }) {
  // 누른 순간에만 펜 긋기를 보인다.
  const [drawn, setDrawn] = useState(null)
  const finished = m.status === 'done' || m.status === 'stopped'
  return (
    <article className="flex flex-col gap-2.5">
      <div className="border-l-2 border-primary-container pl-4 flex flex-col gap-3">
        <RecordLines record={m.record} />
        {m.status === 'writing' && m.progress && !m.content ? (
          <Progress progress={m.progress} />
        ) : m.content ? (
          <div className="md anywhere text-body-md font-body-md text-on-surface">
            <Markdown remarkPlugins={[remarkGfm]} components={components}>{m.content}</Markdown>
          </div>
        ) : (
          m.status !== 'failed' && <p className="text-body-md font-body-md text-on-surface-variant">{m.status === 'writing' ? '답을 준비하는 중' : '-'}</p>
        )}
        {m.status === 'failed' && <Problem problem={m.problem} actions={last && ready ? (name) => onProblem(name, m) : null} />}
        <Sources sources={m.record?.sources} onOpen={(i) => onOpenSource?.(m.id, i)} />
      </div>
      {finished && (
        <div className="pl-4 flex items-center justify-between gap-4">
          <span data-meta className="text-body-sm font-body-sm text-on-surface-variant tabular-nums">
            {speedLine(m.firstMs, m.tps)}
            {m.status === 'stopped' && ' · 멈춤'}
          </span>
          {onGrade && (
            <div className="flex items-center gap-2">
              {GRADES.map((g) => {
                const on = m.grade === g.key
                return (
                  <button
                    key={g.key}
                    type="button"
                    aria-pressed={on}
                    className={`${gradeBase} ${on ? g.on : gradeOff}`}
                    onClick={() => {
                      setDrawn(on ? null : g.key)
                      onGrade(m.id, on ? null : g.key)
                    }}
                  >
                    <svg aria-hidden="true" className={`w-3.5 h-3.5 fill-none ${on ? g.stroke : 'stroke-current'} ${on && drawn === g.key ? 'stroke-in' : ''}`} strokeLinecap="round" strokeWidth="1.8" viewBox="0 0 16 16">
                      <path d={g.d} />
                    </svg>
                    <span>{g.label}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      )}
      {m.truncated && <p className="pl-4 text-body-sm font-body-sm text-on-surface-variant">앞부분 대화는 모델이 더 이상 보지 않습니다.</p>}
      {m.status === 'error' && (
        <p role="alert" className="pl-4 flex items-center flex-wrap gap-3 text-body-sm font-body-sm text-tertiary">
          답을 끝까지 받지 못했습니다.
          {last && <button className={secondaryButton} type="button" onClick={onRetry} disabled={!ready}>다시 답 받기</button>}
        </p>
      )}
    </article>
  )
}
