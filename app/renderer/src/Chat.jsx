import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { modelStats } from '../../shared/results.js'
import ChatView from './views/ChatView.jsx'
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
  const [tooLong, setTooLong] = useState(false)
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
    if (!text || !ready || writing || file?.reading) return
    follow.current = true
    setTooLong(false)
    onDraft('')
    const sent = await window.app.send(activeId, text)
    if (sent === true) return
    onDraft(text)
    setTooLong(sent === 'long')
  }

  // 다른 대화로 가면 쓰던 답은 거기까지만 남긴다.
  const show = (id) => {
    if (id !== activeId) window.app.stop()
    follow.current = true
    onActive(id)
    input.current?.focus()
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
      {tooLong && <p role="alert" className="font-body-sm text-body-sm text-tertiary">질문이 너무 깁니다. 줄여서 다시 보내 주세요.</p>}
      {engine.fellBack && ready && <p className="font-body-sm text-body-sm text-on-surface-variant">GPU로 열지 못해 CPU로 열었습니다.</p>}
    </>
  )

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
        onStop={() => window.app.stop()}
        onRetry={async () => {
          follow.current = true
          setTooLong((await window.app.retry(activeId)) === 'long')
        }}
        onGrade={(id, grade) => onGraded(activeId, id, grade)}
        onSelect={show}
        onNewChat={() => show(null)}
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
          onModels={openModels}
          onOpenData={() => window.app.openDataFolder()}
          onClose={() => setInfo(false)}
        />
      )}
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
