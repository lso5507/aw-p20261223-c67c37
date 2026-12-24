import { useEffect, useState } from 'react'
import { gb } from '../../shared/format.js'
import AddModelDialog from './views/AddModelDialog.jsx'
import ConfirmDialog from './views/ConfirmDialog.jsx'
import ModelsView from './views/ModelsView.jsx'

const IMPORT_ERRORS = {
  NOT_GGUF: 'GGUF 형식의 파일이 아닙니다.',
  SPLIT: '여러 파일로 나뉜 모델은 불러올 수 없습니다.',
  MISSING: '파일을 찾을 수 없습니다.',
  OWN: '앱이 받아 둔 모델입니다. 내 모델 목록에서 바로 고를 수 있습니다.',
}

export default function Models({ state, onChat, onDiagnostics }) {
  const { models, download, engine, memoryGB, recommended } = state
  const [picked, setPicked] = useState(
    () => download?.key ?? state.selected ?? models.find((m) => m.installed || m.partial)?.key ?? recommended,
  )
  const [confirmShort, setConfirmShort] = useState(false)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(null)
  const [importError, setImportError] = useState(null)
  const model = models.find((m) => m.key === picked) ?? models.find((m) => m.key === recommended)

  // 앱 밖에서 파일을 옮기거나 지웠을 수 있다.
  useEffect(() => void window.app.rescan(), [])

  const pick = (key) => {
    setPicked(key)
    setConfirmShort(false)
  }

  const start = (target) => {
    if (target.fit === 'short' && !(confirmShort && target.key === model.key)) {
      pick(target.key)
      return setConfirmShort(true)
    }
    setConfirmShort(false)
    window.app.download(target.key)
  }

  const use = (key) => {
    if (!(engine.key === key && engine.status === 'ready')) window.app.open(key)
    onChat()
  }

  const importFile = async (replaceKey) => {
    setImportError(null)
    const result = await window.app.importFile(replaceKey)
    if (result?.error) setImportError(IMPORT_ERRORS[result.error])
    else if (result) pick(result.key)
  }

  return (
    <>
      <ModelsView
        {...{ memoryGB, models, recommended, download, confirmShort, importError }}
        picked={model.key}
        onPick={pick}
        onStart={() => start(model)}
        onGet={start}
        onUse={() => use(model.key)}
        onUseKey={use}
        onRemove={setRemoving}
        onRelocate={importFile}
        onAddRepo={() => setAdding(true)}
        onImportFile={() => importFile()}
        onPause={() => window.app.pause()}
        onResume={() => window.app.download(download.key)}
        onCancel={() => window.app.cancel()}
        onBack={models.some((m) => m.installed) ? onChat : undefined}
        // 시안에 없는 버튼이라 문제가 생겼을 때만 보인다.
        onDiagnostics={download?.status === 'error' || engine.status === 'error' ? onDiagnostics : undefined}
      />
      {adding && (
        <AddFromRepo
          busy={['downloading', 'verifying'].includes(download?.status)}
          onClose={() => setAdding(false)}
          onAdded={(key) => {
            pick(key)
            setAdding(false)
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          message={
            removing.custom === 'file'
              ? `${removing.name}: 목록에서만 뺍니다. 원본 파일은 그대로입니다.`
              : removing.installed
                ? `${removing.name} 파일(${gb(removing.size)})을 지울까요? 대화 기록은 남습니다.`
                : `${removing.name}: 받다 만 파일을 지우고 목록에서 뺍니다.`
          }
          action={removing.custom === 'file' || !removing.installed ? '목록에서 빼기' : '지우기'}
          onCancel={() => setRemoving(null)}
          onConfirm={async () => {
            setRemoving(null)
            if (removing.key === picked) pick(recommended)
            await window.app.remove(removing.key)
          }}
        />
      )}
    </>
  )
}

const HF_ERRORS = {
  INPUT: '조직/저장소 형식이나 huggingface.co 주소를 넣어 주세요.',
  NOT_FOUND: '저장소를 찾을 수 없습니다. 주소를 확인해 주세요.',
  GATED: '로그인이나 동의가 필요한 저장소는 받을 수 없습니다.',
  NONE: '이 저장소에는 받을 수 있는 GGUF 파일이 없습니다.',
  NET: '연결할 수 없습니다. 인터넷을 확인해 주세요.',
}

function AddFromRepo({ busy, onClose, onAdded }) {
  const [repo, setRepo] = useState('')
  const [result, setResult] = useState({})
  const [picked, setPicked] = useState(null)
  const [finding, setFinding] = useState(false)

  const find = async () => {
    if (!repo.trim() || finding) return
    setFinding(true)
    setResult({})
    setPicked(null)
    try {
      setResult(await window.app.findFiles(repo))
    } catch {
      setResult({ error: 'NET' })
    } finally {
      setFinding(false)
    }
  }

  const message = finding
    ? '파일 목록을 가져오는 중'
    : result.error
      ? HF_ERRORS[result.error]
      : busy && picked
        ? '받는 중인 모델이 끝난 뒤에 받을 수 있습니다.'
        : null

  return (
    <AddModelDialog
      {...{ repo, message }}
      error={!finding && Boolean(result.error)}
      files={result.files}
      picked={picked}
      onPick={setPicked}
      onRepo={(value) => {
        setRepo(value)
        // 주소를 고치면 이전 저장소의 목록은 지운다.
        setResult({})
        setPicked(null)
      }}
      onFind={find}
      blocked={busy}
      onDownload={async () => {
        const key = await window.app.addModel(picked)
        if (key) onAdded(key)
      }}
      onCancel={onClose}
    />
  )
}
