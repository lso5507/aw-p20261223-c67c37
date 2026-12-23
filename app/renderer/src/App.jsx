import { useEffect, useRef, useState } from 'react'
import Chat from './Chat.jsx'
import Models from './Models.jsx'

export default function App() {
  const [state, setState] = useState(null)
  const [screen, setScreen] = useState(null)
  const [messages, setMessages] = useState([])
  const [toast, setToast] = useState(null)
  const timer = useRef()

  useEffect(() => {
    const offState = window.app.onState(setState)
    const offChat = window.app.onChat((event) =>
      setMessages((list) =>
        list.map((m) => {
          if (m.id !== event.id) return m
          if (event.type === 'delta') return { ...m, content: m.content + event.text }
          if (event.type === 'error') return { ...m, status: 'error' }
          return { ...m, status: event.stopped ? 'stopped' : 'done', firstMs: event.firstMs, tps: event.tps, truncated: event.truncated }
        }),
      ),
    )
    window.app.getState().then((first) => {
      setState(first)
      setScreen(first.models.some((m) => m.installed && m.key === first.selected) ? 'chat' : 'models')
    })
    return () => (offState(), offChat())
  }, [])

  if (!state || !screen) return <main className="boot">여는 중</main>

  const copyDiagnostics = async () => {
    await window.app.copyDiagnostics()
    setToast('복사했습니다. 대화 내용은 들어 있지 않습니다.')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), 4000)
  }

  return (
    <>
      {screen === 'models' ? (
        <Models state={state} onChat={() => setScreen('chat')} onDiagnostics={copyDiagnostics} />
      ) : (
        <Chat
          state={state}
          messages={messages}
          setMessages={setMessages}
          onModels={() => setScreen('models')}
          onDiagnostics={copyDiagnostics}
        />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}
