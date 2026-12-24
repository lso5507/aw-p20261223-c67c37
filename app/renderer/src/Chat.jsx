import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { modelStats } from '../../shared/results.js'
import { findUrls, skipsUrls } from '../../shared/urls.js'
import ChatView from './views/ChatView.jsx'
import { QueryDialog, SearchDialog } from './views/SearchDialogs.jsx'
import InfoPanel from './views/InfoPanel.jsx'
import { secondaryButton } from './views/ui.js'

export default function Chat({ state, conversations, activeId, draft, onDraft, onActive, onGraded, onModels, onResults, onDiagnostics }) {
  const { engine, models, useGpu } = state
  const [info, setInfo] = useState(false)
  const scroller = useRef(null)
  const follow = useRef(true)
  const lastTop = useRef(0)
  const input = useRef(null)
  const model = models.find((m) => m.key === engine.key)
  const messages = conversations.find((c) => c.id === activeId)?.messages ?? []
  const writing = messages.some((m) => m.status === 'writing')
  const ready = engine.status === 'ready'
  const seconds = useElapsed(engine)
  // 보내지 못한 이유: false | 'long' | 'long-web'
  const [tooLong, setTooLong] = useState(false)
  // 검색 설정 대화상자: null | 'enable' | 'settings'
  const [searchDialog, setSearchDialog] = useState(null)
  // [읽지 않기]를 누른 때의 주소. 그 주소에만 적용한다.
  const [skipped, setSkipped] = useState('')
  // 보냈지만 아직 대화에 들어가지 않은 질문(검색어를 만들거나 확인받는 중)
  const [sending, setSending] = useState(null)
  const { search, preparing, confirm } = state
  const searchOn = search.on.includes(activeId ?? '')
  const urlKey = findUrls(draft).join(' ')
  const skipUrls = skipsUrls(skipped, draft)
  // 주소를 지웠다가 다시 붙이면 새로 정한다.
  useEffect(() => {
    if (!urlKey) setSkipped('')
  }, [urlKey])
  const conversation = conversations.find((c) => c.id === activeId)
  const file = state.files?.[activeId ?? '']

  const toBottom = () => {
    if (follow.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }
  useEffect(() => input.current?.focus(), [])
  useEffect(() => setTooLong(false), [activeId, file?.file?.name, file?.file?.section])
  useLayoutEffect(toBottom, [messages])
  // 창 크기가 바뀌거나 알림 줄이 생겨 대화 영역이 달라져도 맨 아래를 따라간다.
  const hasMessages = messages.length > 0
  useEffect(() => {
    if (!scroller.current) return
    const observer = new ResizeObserver(toBottom)
    observer.observe(scroller.current)
    return () => observer.disconnect()
  }, [hasMessages])

  const submit = async () => {
    const text = draft.trim()
    if (!text || !ready || writing || preparing || file?.reading) return
    follow.current = true
    setTooLong(false)
    onDraft('')
    setSending({ conversationId: activeId ?? '', text })
    const sent = await window.app.send(activeId, text, { web: !skipUrls })
    setSending(null)
    if (sent === true) return
    onDraft(text)
    // 입력창을 비우는 동안 풀린 [읽지 않기]를 되살린다.
    setSkipped(skipped)
    setTooLong(typeof sent === 'string' && sent)
  }

  // 다른 대화로 가면 쓰던 답은 거기까지만 남긴다.
  const show = (id) => {
    if (id !== activeId) window.app.stop()
    follow.current = true
    onActive(id)
    input.current?.focus()
  }

  const toggleSearch = async () => {
    if ((await window.app.setSearch(activeId, !searchOn)) === 'setup') setSearchDialog('enable')
    else input.current?.focus()
  }

  const submitSearch = async (config) => {
    await window.app.configureSearch(config)
    if (searchDialog === 'enable') await window.app.setSearch(activeId, true)
    setSearchDialog(null)
  }

  const retry = async (options) => {
    follow.current = true
    const sent = await window.app.retry(activeId, options)
    setTooLong(typeof sent === 'string' && sent)
  }

  // 검색·읽기 실패의 버튼. 제공자를 바꿔도 자동으로 다시 보내지 않는다.
  const onProblem = (name, message) => {
    if (name === 'settings') setSearchDialog('settings')
    else if (name === 'paste') {
      onDraft(messages[messages.indexOf(message) - 1]?.content ?? '')
      input.current?.focus()
    } else retry(name === 'noweb' ? { web: false } : undefined)
  }

  const openModels = () => {
    setInfo(false)
    onModels()
  }

  const notice = (
    <>
      {engine.status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-2 font-body-sm text-body-sm">
          <span className="text-tertiary mr-1">
            {engine.crashed ? '모델이 멈췄습니다.' : `모델을 열지 못했습니다.${model?.custom && model.fit !== 'short' ? ' 이 앱에서 지원하지 않는 모델일 수 있습니다.' : ''}`}
          </span>
          {model?.fit === 'short' && <span className="text-on-surface-variant mr-1">이 PC의 메모리가 부족할 수 있습니다. 더 작은 모델을 골라 보세요.</span>}
          {engine.crashed && <button className={secondaryButton} type="button" onClick={() => window.app.open(engine.key)}>다시 열기</button>}
          <button className={secondaryButton} type="button" onClick={() => window.app.open(engine.key, { gpu: false })}>GPU 없이 다시 열기</button>
          <button className={secondaryButton} type="button" onClick={openModels}>다른 모델 고르기</button>
          <button className={secondaryButton} type="button" onClick={onDiagnostics}>진단 정보 복사</button>
        </div>
      )}
      {tooLong && (
        <p role="alert" className="font-body-sm text-body-sm text-tertiary">
          {tooLong === 'long-web'
            ? '질문이 길어 웹 자료를 함께 넣을 수 없습니다. 질문을 줄이거나, 웹 검색을 끄고 주소는 읽지 않기를 눌러 보내 주세요.'
            : '질문이 너무 깁니다. 줄여서 다시 보내 주세요.'}
        </p>
      )}
      {engine.fellBack && ready && <p className="font-body-sm text-body-sm text-on-surface-variant">GPU로 열지 못해 CPU로 열었습니다.</p>}
    </>
  )

  const here = (value) => value && value.conversationId === (activeId ?? '')
  const pending = here(sending) && (here(preparing) || here(confirm)) ? sending.text : null

  const stats = modelStats(conversations, engine.key)

  return (
    <>
      <ChatView
        {...{ messages, draft, engine, seconds, ready, writing, notice, conversations, activeId, onResults, file }}
        onDraft={(value) => {
          setTooLong(false)
          onDraft(value)
        }}
        needsFile={state.needsFile?.includes(conversation?.id)}
        onPickFile={() => window.app.pickFile(activeId)}
        onDropFile={(dropped) => window.app.attachDropped(activeId, dropped)}
        onCancelFile={() => window.app.cancelAttach(activeId)}
        onRemoveFile={() => window.app.detach(activeId)}
        onSection={(section) => window.app.setSection(activeId, section)}
        modelName={model?.name ?? '모델 없음'}
        onSend={submit}
        search={{ on: searchOn, provider: search.provider }}
        onToggleSearch={toggleSearch}
        skipUrls={skipUrls}
        onSkipUrls={() => setSkipped(urlKey)}
        preparing={here(preparing)}
        pending={pending}
        onProblem={onProblem}
        onOpenSource={(messageId, index) => window.app.openSource(activeId, messageId, index)}
        onStop={() => window.app.stop()}
        onRetry={() => retry()}
        onGrade={(id, grade) => onGraded(activeId, id, grade)}
        onSelect={show}
        onNewChat={() => {
          // 새 대화는 검색을 끈 채 시작한다.
          window.app.setSearch(null, false)
          show(null)
        }}
        onModels={openModels}
        onInfo={() => setInfo(true)}
        grades={stats}
        speed={stats}
        scrollRef={scroller}
        inputRef={input}
        onScroll={(e) => {
          // 조금이라도 위로 올리면 따라가지 않고, 다시 맨 아래 근처로 내리면 따라간다.
          const el = e.currentTarget
          const below = el.scrollHeight - el.scrollTop - el.clientHeight
          follow.current = el.scrollTop < lastTop.current && below > 1 ? false : below < 40
          lastTop.current = el.scrollTop
        }}
      />
      {info && (
        <InfoPanel
          {...{ engine, useGpu, onDiagnostics }}
          modelName={model?.name}
          onGpu={(value) => window.app.setGpu(value)}
          search={search}
          onSearchSettings={() => {
            setInfo(false)
            setSearchDialog('settings')
          }}
          onModels={openModels}
          onOpenData={() => window.app.openDataFolder()}
          onClose={() => setInfo(false)}
        />
      )}
      {searchDialog && (
        <SearchDialog
          mode={searchDialog}
          search={search}
          onSaveKey={(key) => window.app.setSearchKey(key)}
          onRemoveKey={() => window.app.removeSearchKey()}
          onSubmit={submitSearch}
          onClose={() => setSearchDialog(null)}
        />
      )}
      {confirm && <QueryDialog confirm={confirm} onAnswer={(answer) => window.app.confirmQuery(answer)} />}
    </>
  )
}

/** 모델을 여는 동안 흐른 초. */
function useElapsed(engine) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (engine.status !== 'loading') return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [engine.status])
  return engine.status === 'loading' ? Math.max(0, Math.round((now - engine.since) / 1000)) : 0
}
