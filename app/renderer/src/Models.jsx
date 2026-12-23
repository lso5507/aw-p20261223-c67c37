import { useState } from 'react'
import ModelsView from './views/ModelsView.jsx'

export default function Models({ state, onChat, onDiagnostics }) {
  const { models, download, engine, memoryGB, recommended } = state
  const [picked, setPicked] = useState(
    () => download?.key ?? state.selected ?? models.find((m) => m.installed || m.partial)?.key ?? recommended,
  )
  const [confirmShort, setConfirmShort] = useState(false)
  const model = models.find((m) => m.key === picked)

  return (
    <ModelsView
      {...{ memoryGB, models, recommended, picked, download, confirmShort }}
      onPick={(key) => {
        setPicked(key)
        setConfirmShort(false)
      }}
      onStart={() => {
        if (model.fit === 'short' && !confirmShort) return setConfirmShort(true)
        setConfirmShort(false)
        window.app.download(model.key)
      }}
      onUse={() => {
        if (!(engine.key === model.key && engine.status === 'ready')) window.app.open(model.key)
        onChat()
      }}
      onPause={() => window.app.pause()}
      onResume={() => window.app.download(download.key)}
      onCancel={() => window.app.cancel()}
      onBack={models.some((m) => m.installed) ? onChat : undefined}
      // 시안에 없는 버튼이라 문제가 생겼을 때만 보인다.
      onDiagnostics={download?.status === 'error' || engine.status === 'error' ? onDiagnostics : undefined}
    />
  )
}
