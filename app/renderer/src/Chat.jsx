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
  const input = useRef(null)
  const model = models.find((m) => m.key === engine.key)
  const messages = conversations.find((c) => c.id === activeId)?.messages ?? []
  const writing = messages.some((m) => m.status === 'writing')
  const ready = engine.status === 'ready'
  const seconds = useElapsed(engine)

  const toBottom = () => {
    if (follow.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }
  useEffect(() => input.current?.focus(), [])
  useLayoutEffect(toBottom, [messages])
  useEffect(() => {
    window.addEventListener('resize', toBottom)
    return () => window.removeEventListener('resize', toBottom)
  }, [])

  const submit = async () => {
    const text = draft.trim()
    if (!text || !ready || writing) return
    follow.current = true
    onDraft('')
    if (!(await window.app.send(activeId, text))) onDraft(text)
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
            {engine.crashed ? '모델이 멈췄습니다.' : `모델을 열지 못했습니다.${model?.custom ? ' 이 앱에서 지원하지 않는 모델일 수 있습니다.' : ''}`}
          </span>
          {engine.crashed && <button className={secondaryButton} type="button" onClick={() => window.app.open(engine.key)}>다시 열기</button>}
          <button className={secondaryButton} type="button" onClick={() => window.app.open(engine.key, { gpu: false })}>GPU 없이 다시 열기</button>
          <button className={secondaryButton} type="button" onClick={openModels}>다른 모델 고르기</button>
          <button className={secondaryButton} type="button" onClick={onDiagnostics}>진단 정보 복사</button>
        </div>
      )}
      {engine.fellBack && ready && <p className="font-body-sm text-body-sm text-on-surface-variant">GPU로 열지 못해 CPU로 열었습니다.</p>}
    </>
  )

  const stats = modelStats(conversations, engine.key)

  return (
    <>
      <ChatView
        {...{ messages, draft, engine, seconds, ready, writing, notice, conversations, activeId, onDraft, onResults }}
        modelName={model?.name ?? '모델 없음'}
        onSend={submit}
        onStop={() => window.app.stop()}
        onRetry={() => {
          follow.current = true
          window.app.retry(activeId)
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
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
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
