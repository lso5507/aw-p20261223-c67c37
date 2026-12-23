import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { speedLine } from '../../shared/format.js'
import { isSendKey } from '../../shared/ime.js'

// 답 속의 링크와 그림은 외부 접속을 만들지 않도록 글자로만 보인다.
const components = {
  a: ({ children }) => <span>{children}</span>,
  img: ({ alt }) => <span>{alt}</span>,
}

let nextId = 0

export default function Chat({ state, messages, setMessages, onModels, onDiagnostics }) {
  const { engine, models, useGpu } = state
  const [draft, setDraft] = useState('')
  const scroller = useRef(null)
  const follow = useRef(true)
  const input = useRef(null)
  const model = models.find((m) => m.key === engine.key)
  const writing = messages.some((m) => m.status === 'writing')
  const ready = engine.status === 'ready'

  useEffect(() => input.current?.focus(), [])
  useLayoutEffect(() => {
    if (follow.current) scroller.current.scrollTop = scroller.current.scrollHeight
  }, [messages])

  const ask = (history, question) => {
    const id = `a${++nextId}-${Date.now()}`
    // 오류로 끝난 답은 다음 질문에 함께 보내지 않는다.
    const sent = [...history, question]
      .filter((m) => m.content && m.status !== 'error')
      .map(({ role, content }) => ({ role, content }))
    follow.current = true
    setMessages([...history, question, { id, role: 'assistant', content: '', status: 'writing' }])
    window.app.send(id, sent)
  }

  const submit = () => {
    const text = draft.trim()
    if (!text || !ready || writing) return
    setDraft('')
    ask(messages, { id: `u${++nextId}-${Date.now()}`, role: 'user', content: text })
  }

  const retry = () => ask(messages.slice(0, -2), messages.at(-2))

  const newChat = () => {
    window.app.stop()
    setMessages([])
    input.current?.focus()
  }

  return (
    <div className="chat">
      <header className="top">
        <div className="model-line">
          <strong>{model?.name ?? '모델 없음'}</strong>
          <Status engine={engine} />
        </div>
        <label className="toggle">
          <input type="checkbox" checked={useGpu} disabled={engine.status === 'loading'} onChange={(e) => window.app.setGpu(e.target.checked)} />
          GPU 사용
        </label>
        <button onClick={newChat} disabled={!messages.length}>새 대화</button>
        <button onClick={onModels}>모델 고르기</button>
        <button onClick={onDiagnostics}>진단 정보 복사</button>
      </header>

      <div
        className="scroll"
        ref={scroller}
        onScroll={(e) => {
          const el = e.currentTarget
          follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
        }}
      >
        <div className="column">
          {!messages.length && (
            <div className="empty">
              <h1>평소 말투로 물어보세요</h1>
              <p>답마다 첫 글자가 나오기까지 걸린 시간과 쓰는 속도를 보여 줍니다.</p>
              <p className="dim">AI가 만든 답이라 틀릴 수 있습니다.</p>
            </div>
          )}
          {messages.map((m, i) =>
            m.role === 'user' ? (
              <div key={m.id} className="mine">{m.content}</div>
            ) : (
              <article key={m.id} className="answer">
                <div className="md">
                  {m.content ? (
                    <Markdown remarkPlugins={[remarkGfm]} components={components}>{m.content}</Markdown>
                  ) : (
                    m.status === 'writing' && <p className="dim">답을 준비하는 중</p>
                  )}
                </div>
                {(m.status === 'done' || m.status === 'stopped') && (
                  <p className="meta">{speedLine(m.firstMs, m.tps)}{m.status === 'stopped' && ' · 멈춤'}</p>
                )}
                {m.truncated && <p className="meta">앞부분 대화는 모델이 더 이상 보지 않습니다.</p>}
                {m.status === 'error' && (
                  <p className="meta danger">
                    답을 끝까지 받지 못했습니다.{' '}
                    {i === messages.length - 1 && <button onClick={retry} disabled={!ready}>다시 답 받기</button>}
                  </p>
                )}
              </article>
            ),
          )}
        </div>
      </div>

      <div className="composer">
        <div className="column">
          {engine.status === 'error' && (
            <div className="notice" role="alert">
              <span className="danger">모델을 열지 못했습니다.</span>
              <button onClick={() => window.app.open(engine.key, { gpu: false })}>GPU 없이 다시 열기</button>
              <button onClick={onModels}>다른 모델 고르기</button>
              <button onClick={onDiagnostics}>진단 정보 복사</button>
            </div>
          )}
          {engine.fellBack && ready && <p className="meta">GPU로 열지 못해 CPU로 열었습니다.</p>}
          <div className="input-row">
            <textarea
              ref={input}
              rows={2}
              value={draft}
              aria-label="메시지"
              placeholder="메시지를 입력하세요. 줄바꿈은 Shift+Enter"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // 조합 중 Enter는 기본 동작(글자 확정)에 맡긴다.
                if (!isSendKey(e)) return
                e.preventDefault()
                submit()
              }}
            />
            {writing ? (
              <button onClick={() => window.app.stop()}>답 멈추기</button>
            ) : (
              <button className="primary" onClick={submit} disabled={!ready || !draft.trim()}>보내기</button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function Status({ engine }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (engine.status !== 'loading') return
    const timer = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(timer)
  }, [engine.status])
  if (engine.status === 'loading') return <span role="status">모델을 여는 중 {Math.max(0, Math.round((now - engine.since) / 1000))}초</span>
  if (engine.status === 'ready') return <span role="status">준비됨 · {engine.device}</span>
  if (engine.status === 'error') return <span role="status" className="danger">열기 실패</span>
  return <span role="status">모델을 골라 주세요</span>
}
