import { useEffect, useRef, useState } from 'react'
import { askedCount, resultRows } from '../../shared/results.js'
import Chat from './Chat.jsx'
import Models from './Models.jsx'
import ResultsView from './views/ResultsView.jsx'

// 메인 프로세스가 저장하는 대화를 화면에 따라 적는다.
const apply = (list, event) => {
  if (event.type === 'start') {
    const at = list.findIndex((c) => c.id === event.conversation.id)
    return at < 0 ? [event.conversation, ...list] : list.with(at, event.conversation)
  }
  return list.map((c) =>
    c.id !== event.conversationId
      ? c
      : { ...c, messages: c.messages.map((m) => (m.id !== event.id ? m : event.type === 'delta' ? { ...m, content: m.content + event.text } : { ...m, ...event.patch })) },
  )
}

export default function App() {
  const [state, setState] = useState(null)
  const [screen, setScreen] = useState(null)
  const [conversations, setConversations] = useState([])
  const [activeId, setActiveId] = useState(null)
  const [draft, setDraft] = useState('')
  const [toast, setToast] = useState(null)
  const [note, setNote] = useState(null)
  const timer = useRef()

  useEffect(() => {
    const offState = window.app.onState(setState)
    const offChat = window.app.onChat((event) => {
      if (event.type === 'start') setActiveId(event.conversation.id)
      setConversations((list) => apply(list, event))
    })
    Promise.all([window.app.getState(), window.app.getHistory()]).then(([first, history]) => {
      setState(first)
      setConversations(history)
      setActiveId(history[0]?.id ?? null)
      setScreen(first.models.some((m) => m.installed && m.key === first.selected) ? 'chat' : 'models')
    })
    return () => (offState(), offChat())
  }, [])

  if (!state || !screen) return <main className="h-screen grid place-items-center text-on-surface-variant">여는 중</main>

  const copyDiagnostics = async () => {
    await window.app.copyDiagnostics()
    setToast('복사했습니다. 대화 내용은 들어 있지 않습니다.')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast(null), 4000)
  }

  const chat = () => setScreen('chat')

  return (
    <>
      {screen === 'models' && <Models state={state} onChat={chat} onDiagnostics={copyDiagnostics} />}
      {screen === 'results' && (
        <ResultsView
          rows={resultRows(conversations, state.models)}
          asked={askedCount(conversations)}
          note={note}
          onBack={chat}
          onSave={async () => {
            const saved = await window.app.saveResults()
            if (saved) setNote(saved.error ? '저장하지 못했습니다. 다른 위치를 골라 다시 저장해 주세요.' : `저장했습니다: ${saved.name}`)
          }}
        />
      )}
      {screen === 'chat' && (
        <Chat
          {...{ state, conversations, activeId, draft }}
          onDraft={setDraft}
          onActive={setActiveId}
          onGraded={(conversationId, id, grade) => {
            setConversations((list) => apply(list, { conversationId, id, patch: { grade: grade ?? undefined } }))
            window.app.grade(conversationId, id, grade)
          }}
          onModels={() => setScreen('models')}
          onResults={() => {
            setNote(null)
            setScreen('results')
          }}
          onDiagnostics={copyDiagnostics}
        />
      )}
      {toast && (
        <div role="status" className="pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-28 z-50 w-max max-w-[calc(100%-32px)] rounded-lg bg-inverse-surface text-inverse-on-surface font-body-sm text-body-sm px-4 py-2.5 shadow-[0_4px_16px_rgba(0,0,0,0.18)]">
          {toast}
        </div>
      )}
    </>
  )
}
