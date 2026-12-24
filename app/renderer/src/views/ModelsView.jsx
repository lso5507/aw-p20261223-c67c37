// S1 모델 고르기. docs/design/screens/download.html 이식. 값은 모두 props로 받는다.
import { gb, remaining } from '../../../shared/format.js'
import Radio from './Radio.jsx'
import { primaryButton, secondaryButton } from './ui.js'

const FIT = { ok: '맞음', tight: '빠듯함', short: '부족' }
const badge = 'px-1.5 py-0.5 text-[11px] leading-none font-medium rounded bg-secondary-container text-[#1f6b4f]'

export default function ModelsView({ memoryGB, models, recommended, picked, onPick, download, confirmShort, onStart, onUse, onPause, onResume, onCancel, onBack, onAddRepo, onImportFile, onDiagnostics, onGet, onUseKey, onRemove, onRelocate, importError }) {
  const model = models.find((m) => m.key === picked)
  const listed = models.filter((m) => !m.custom)
  // 받은 모델과 직접 더한 모델. 추천 모델은 아래 목록에도 그대로 남는다.
  const mine = models.filter((m) => m.custom || m.installed)
  const showMine = Boolean(onRemove) && mine.length > 0
  return (
    <div className="manuscript-bg text-on-surface font-body-md text-body-md h-screen w-screen overflow-hidden flex items-center justify-center p-6">
      <main className="w-full max-w-[880px] h-full max-h-full bg-surface-container-lowest border border-outline-variant rounded-lg flex flex-col overflow-hidden">
        <header className="shrink-0 px-8 pt-7 pb-5 border-b border-outline-variant/60 flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">모델 고르기</h1>
            <span className="font-body-sm text-body-sm text-on-surface-variant shrink-0 flex items-baseline gap-4">
              이 PC 메모리 {memoryGB}GB
              {onBack && (
                <button className={secondaryButton} type="button" onClick={onBack}>대화로 돌아가기</button>
              )}
            </span>
          </div>
          <p className="font-body-sm text-body-sm text-on-surface-variant">모델은 고른 것만 받습니다. 답은 이 PC에서 만듭니다. 웹 검색을 쓰면 검색어가 밖으로 나가고, 열어 본 사이트에 이 PC의 IP가 남습니다.</p>
        </header>
        <div className="flex-1 min-h-0 overflow-y-auto px-8 py-2">
          {showMine && (
            <>
              <section aria-label="내 모델" className="flex flex-col pb-3">
                <h2 className={groupHead}>내 모델</h2>
                <ul>
                  {mine.map((m) => (
                    <Mine key={m.key} {...{ model: m, download, onUseKey, onGet, onRemove, onRelocate }} />
                  ))}
                </ul>
              </section>
              <h2 className={groupHead}>추천 모델</h2>
            </>
          )}
          <fieldset aria-label="모델 목록" className="flex flex-col">
            {listed.map((m) => (
              <label key={m.key} className="relative group flex items-start gap-3.5 py-3.5 border-b border-outline-variant/60 cursor-pointer hover:bg-surface-container-low/50 transition-colors">
                <Radio className="mt-1" name="model" value={m.key} checked={m.key === picked} onChange={() => onPick(m.key)} />
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                  <div className="flex items-baseline justify-between gap-4 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-on-surface">{m.name}</span>
                      {m.key === recommended && <span className={badge}>추천</span>}
                      {m.installed && <span className={badge}>받음</span>}
                    </div>
                    <div className="flex items-center flex-wrap gap-x-4 font-body-sm text-body-sm text-on-surface-variant tabular-nums">
                      <span>{m.source}</span>
                      <span>{gb(m.size)}</span>
                      <span>{m.memRecommended}GB 권장</span>
                      <span className={m.fit === 'short' ? 'text-[#b3261e] font-medium' : 'text-on-surface font-medium'}>{FIT[m.fit]}</span>
                      <span>{m.license}</span>
                    </div>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant">{m.note}</p>
                </div>
              </label>
            ))}
          </fieldset>
          {importError && <p role="alert" className="pt-4 font-body-sm text-body-sm text-tertiary">{importError}</p>}
          {(onAddRepo || onImportFile || onDiagnostics) && (
            <div className="flex items-center flex-wrap gap-3 py-4">
              {onAddRepo && <button className={secondaryButton} type="button" onClick={onAddRepo}>Hugging Face에서 추가</button>}
              {onImportFile && <button className={secondaryButton} type="button" onClick={onImportFile}>PC의 파일 불러오기</button>}
              {onDiagnostics && <button className={`${secondaryButton} ml-auto`} type="button" onClick={onDiagnostics}>진단 정보 복사</button>}
            </div>
          )}
        </div>
        <footer className="shrink-0 px-8 py-4 border-t border-outline-variant/60 bg-surface-container-lowest flex items-center justify-between flex-wrap gap-4">
          <Footer {...{ model, models, download, confirmShort, onStart, onUse, onPause, onResume, onCancel, onRelocate }} />
        </footer>
      </main>
    </div>
  )
}

const groupHead = 'pt-3 pb-1 font-body-sm text-body-sm font-medium text-on-surface-variant'

function Mine({ model: m, download, onUseKey, onGet, onRemove, onRelocate }) {
  const active = download && ['downloading', 'verifying'].includes(download.status)
  const receiving = download?.key === m.key && active
  const missing = m.custom === 'file' && !m.installed
  return (
    <li className="flex items-center justify-between flex-wrap gap-x-4 gap-y-2 py-2.5 border-b border-outline-variant/60">
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <div className="flex items-center flex-wrap gap-x-2">
          <span className="font-medium text-on-surface anywhere">{m.name}</span>
          {m.custom && <span className={badge}>{m.custom === 'hf' ? '직접 추가' : 'PC 파일'}</span>}
          <span className="font-body-sm text-body-sm text-on-surface-variant tabular-nums">{gb(m.size)}</span>
          {m.custom && m.fit === 'short' && <span className="font-body-sm text-body-sm font-medium text-[#b3261e]">메모리 부족할 수 있음</span>}
        </div>
        {m.custom && (
          <p className="font-body-sm text-body-sm text-on-surface-variant anywhere">
            {m.custom === 'hf' ? `${m.note}, 라이선스 ${m.license}. 동작을 보증하지 않습니다.` : `${m.note} (동작을 보증하지 않습니다.)`}
          </p>
        )}
        {missing && <p role="alert" className="font-body-sm text-body-sm text-tertiary">파일을 찾을 수 없습니다.</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0 ml-auto">
        {m.installed && <button className={secondaryButton} type="button" aria-label={`${m.name} 사용`} onClick={() => onUseKey(m.key)}>사용</button>}
        {missing && <button className={secondaryButton} type="button" onClick={() => onRelocate(m.key)}>다시 찾기</button>}
        {m.custom === 'hf' && !m.installed && (
          <button className={secondaryButton} type="button" disabled={active} onClick={() => onGet(m)}>{receiving ? '받는 중' : m.partial ? '이어 받기' : '받기'}</button>
        )}
        <button className={secondaryButton} type="button" disabled={receiving} aria-label={`${m.name} ${m.installed && m.custom !== 'file' ? '삭제' : '목록에서 빼기'}`} onClick={() => onRemove(m)}>
          {m.installed && m.custom !== 'file' ? '삭제' : '목록에서 빼기'}
        </button>
      </div>
    </li>
  )
}

function Footer({ model, models, download, confirmShort, onStart, onUse, onPause, onResume, onCancel, onRelocate }) {
  const active = download && ['downloading', 'verifying'].includes(download.status)
  // 받는 중인 모델의 진행은 어느 줄을 골라도 보인다. 받아 둔 모델을 고르면 그 모델을 바로 쓸 수 있다.
  if (download && !model.installed && (active || download.key === model.key)) {
    return <Progress download={download} name={models.find((m) => m.key === download.key).name} {...{ onPause, onResume, onCancel }} />
  }
  return (
    <>
      <span className="font-body-md text-body-md text-on-surface tabular-nums">
        {confirmShort ? <span role="alert" className="text-tertiary">이 PC에서는 열리지 않거나 아주 느릴 수 있습니다.</span> : `선택: ${model.name} ${gb(model.size)}`}
      </span>
      {model.custom === 'file' && !model.installed ? (
        <button className={primaryButton} type="button" onClick={() => onRelocate(model.key)}>다시 찾기</button>
      ) : model.installed ? (
        <button className={primaryButton} type="button" onClick={onUse}>이 모델 사용</button>
      ) : (
        <button className={primaryButton} type="button" disabled={active} onClick={onStart}>
          {confirmShort ? '그래도 받기' : model.partial ? '이어 받기' : '모델 내려받기'}
        </button>
      )}
    </>
  )
}

function Progress({ download, name, onPause, onResume, onCancel }) {
  const { status, received, total, eta, error, shortfall } = download
  const message = {
    NET: received ? `연결이 끊겼습니다. 받은 ${gb(received, 1)}는 남아 있습니다.` : '연결할 수 없습니다. 인터넷을 확인해 주세요.',
    DISK: `저장 공간이 ${gb(shortfall ?? 0, 1)} 부족합니다. 비운 뒤 다시 받아 주세요.`,
    CORRUPT: '받은 파일이 원본과 다릅니다.',
  }[error]
  const cells = Math.floor((received / total) * 30)
  return (
    <div className="w-full flex flex-col gap-2.5">
      <p role="status" className="tabular-nums">
        <span className="font-medium">{name}</span>{' '}
        {status === 'verifying' && '파일을 확인하는 중'}
        {status === 'downloading' && `${gb(received, 1)} / ${gb(total)} · ${remaining(eta)}`}
        {status === 'paused' && `일시정지 · ${gb(received, 1)} / ${gb(total)}`}
        {status === 'error' && <span className="text-tertiary">{message}</span>}
      </p>
      {/* 원고지 진행 칸 (DESIGN.md 1절) */}
      <div aria-hidden="true" className="grid grid-cols-[repeat(30,1fr)] h-4 border border-outline-variant divide-x divide-outline-variant">
        {Array.from({ length: 30 }, (_, i) => (
          <span key={i} className={i < cells ? 'bg-primary-container' : ''} />
        ))}
      </div>
      <div className="flex justify-end gap-2.5">
        {status === 'downloading' && <button className={secondaryButton} type="button" onClick={onPause}>일시정지</button>}
        {(status === 'paused' || status === 'error') && (
          <button className={primaryButton} type="button" onClick={onResume}>{error === 'CORRUPT' || error === 'DISK' ? '다시 받기' : '이어 받기'}</button>
        )}
        <button className={secondaryButton} type="button" onClick={onCancel}>취소</button>
      </div>
    </div>
  )
}
