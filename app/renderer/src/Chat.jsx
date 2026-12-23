import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { averageSpeed } from '../../shared/format.js'
import ChatView from './views/ChatView.jsx'
import InfoPanel from './views/InfoPanel.jsx'
import { secondaryButton } from './views/ui.js'

let nextId = 0

export default function Chat({ state, messages, setMessages, onModels, onDiagnostics }) {
  const { engine, models, useGpu } = state
  const [draft, setDraft] = useState('')
  const [info, setInfo] = useState(false)
  const scroller = useRef(null)
  const follow = useRef(true)
  const input = useRef(null)
  const model = models.find((m) => m.key === engine.key)
  const writing = messages.some((m) => m.status === 'writing')
  const ready = engine.status === 'ready'
  const seconds = useElapsed(engine)

  useEffect(() => input.current?.focus(), [])
  useLayoutEffect(() => {
    if (follow.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [messages])

  const ask = (history, question) => {
    const id = `a${++nextId}-${Date.now()}`
    // 오류로 끝난 답은 다음 질문에 함께 보내지 않는다.
    const sent = [...history, question]
      .filter((m) => m.content && m.status !== 'error')
      .map(({ role, content }) => ({ role, content }))
    follow.current = true
    setMessages([...history, question, { id, role: 'assistant', content: '', status: 'writing', model: engine.key }])
    window.app.send(id, sent)
  }

  const submit = () => {
    const text = draft.trim()
    if (!text || !ready || writing) return
    setDraft('')
    ask(messages, { id: `u${++nextId}-${Date.now()}`, role: 'user', content: text })
  }

  const openModels = () => {
    setInfo(false)
    onModels()
  }

  const notice = (
    <>
      {engine.status === 'error' && (
        <div role="alert" className="flex flex-wrap items-center gap-2 font-body-sm text-body-sm">
          <span className="text-tertiary mr-1">모델을 열지 못했습니다.</span>
          <button className={secondaryButton} type="button" onClick={() => window.app.open(engine.key, { gpu: false })}>GPU 없이 다시 열기</button>
          <button className={secondaryButton} type="button" onClick={openModels}>다른 모델 고르기</button>
          <button className={secondaryButton} type="button" onClick={onDiagnostics}>진단 정보 복사</button>
        </div>
      )}
      {engine.fellBack && ready && <p className="font-body-sm text-body-sm text-on-surface-variant">GPU로 열지 못해 CPU로 열었습니다.</p>}
    </>
  )

  return (
    <>
      <ChatView
        {...{ messages, draft, engine, seconds, ready, writing, notice }}
        modelName={model?.name ?? '모델 없음'}
        onDraft={setDraft}
        onSend={submit}
        onStop={() => window.app.stop()}
        onRetry={() => ask(messages.slice(0, -2), messages.at(-2))}
        onNewChat={() => {
          window.app.stop()
          setMessages([])
          input.current?.focus()
        }}
        onModels={openModels}
        onInfo={() => setInfo(true)}
        speed={averageSpeed(messages.filter((m) => m.model === engine.key))}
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
