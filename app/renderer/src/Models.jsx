import { useState } from 'react'
import { gb, remaining } from '../../shared/format.js'

const FIT = { ok: '이 PC에 맞음', tight: '빠듯함', short: '메모리 부족' }

export default function Models({ state, onChat, onDiagnostics }) {
  const { models, download, engine, memoryGB, recommended } = state
  const [picked, setPicked] = useState(
    () => download?.key ?? state.selected ?? models.find((m) => m.installed || m.partial)?.key ?? recommended,
  )
  const [confirmShort, setConfirmShort] = useState(false)
  const model = models.find((m) => m.key === picked)
  const hasInstalled = models.some((m) => m.installed)

  const pick = (key) => {
    setPicked(key)
    setConfirmShort(false)
  }
  const start = () => {
    if (model.fit === 'short' && !confirmShort) return setConfirmShort(true)
    setConfirmShort(false)
    window.app.download(model.key)
  }
  const use = () => {
    if (!(engine.key === model.key && engine.status === 'ready')) window.app.open(model.key)
    onChat()
  }

  return (
    <div className="page">
      <header className="page-head">
        <h1>모델 고르기</h1>
        <p className="dim">이 PC 메모리 {memoryGB}GB</p>
        {hasInstalled && <button onClick={onChat}>대화로 돌아가기</button>}
      </header>
      <p className="lead">모델은 고른 것만 받습니다. 대화는 이 PC 밖으로 나가지 않습니다.</p>

      <ul className="models" role="radiogroup" aria-label="추천 모델">
        {models.map((m) => (
          <li key={m.key}>
            <label className={m.key === picked ? 'row picked' : 'row'}>
              <input type="radio" name="model" checked={m.key === picked} onChange={() => pick(m.key)} />
              <span className="row-main">
                <span className="row-name">
                  {m.name}
                  {m.key === recommended && <em>추천</em>}
                  {m.installed && <em>받음</em>}
                </span>
                <span className="row-facts">
                  <span>{gb(m.size)}</span>
                  <span>메모리 {m.memRecommended}GB 권장</span>
                  <span className={`fit ${m.fit}`}>{FIT[m.fit]}</span>
                  <span>{m.license}</span>
                  <span>{m.source}</span>
                </span>
                <span className="dim">{m.note}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>

      <footer className="bar">
        <Footer
          model={model}
          download={download}
          models={models}
          confirmShort={confirmShort}
          onStart={start}
          onUse={use}
        />
        <button className="quiet" onClick={onDiagnostics}>진단 정보 복사</button>
      </footer>
    </div>
  )
}

function Footer({ model, download, models, confirmShort, onStart, onUse }) {
  const active = download && ['downloading', 'verifying'].includes(download.status)
  // 받는 중인 모델의 진행은 어느 줄을 골라도 보인다. 받아 둔 모델을 고르면 그 모델을 바로 쓸 수 있다.
  if (download && !model.installed && (active || download.key === model.key)) {
    const target = models.find((m) => m.key === download.key)
    const ratio = download.received / download.total
    const message = {
      NET: `연결이 끊겼습니다. 받은 ${gb(download.received, 1)}는 남아 있습니다.`,
      DISK: `저장 공간이 ${gb(download.shortfall ?? 0, 1)} 부족합니다. 비운 뒤 다시 받아 주세요.`,
      CORRUPT: '받은 파일이 원본과 다릅니다.',
    }[download.error]
    return (
      <div className="progress-area">
        <p role="status">
          <strong>{target.name}</strong>{' '}
          {download.status === 'verifying' && '파일을 확인하는 중'}
          {download.status === 'downloading' &&
            `${gb(download.received, 1)} / ${gb(download.total)} · ${remaining(download.eta)}`}
          {download.status === 'paused' && `일시정지 · ${gb(download.received, 1)} / ${gb(download.total)}`}
          {download.status === 'error' && <span className="danger">{message}</span>}
        </p>
        <div className="cells" aria-hidden="true">
          {Array.from({ length: 30 }, (_, i) => (
            <span key={i} className={i < Math.floor(ratio * 30) ? 'on' : ''} />
          ))}
        </div>
        <div className="actions">
          {download.status === 'downloading' && <button onClick={() => window.app.pause()}>일시정지</button>}
          {download.status !== 'downloading' && download.status !== 'verifying' && (
            <button className="primary" onClick={() => window.app.download(download.key)}>
              {download.error === 'CORRUPT' || download.error === 'DISK' ? '다시 받기' : '이어 받기'}
            </button>
          )}
          <button onClick={() => window.app.cancel()}>취소</button>
        </div>
      </div>
    )
  }
  return (
    <div className="choose">
      <p>
        {confirmShort ? (
          <span className="danger">이 PC에서는 열리지 않거나 아주 느릴 수 있습니다.</span>
        ) : (
          <>선택: {model.name} {gb(model.size)}</>
        )}
      </p>
      {model.installed ? (
        <button className="primary" onClick={onUse}>이 모델 사용</button>
      ) : (
        <button className="primary" disabled={active} onClick={onStart}>
          {confirmShort ? '그래도 받기' : model.partial ? '이어 받기' : '모델 내려받기'}
        </button>
      )}
    </div>
  )
}
