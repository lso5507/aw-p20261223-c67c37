// S1a 모델 직접 추가. docs/design/screens/add-model.html 이식. 값은 모두 props로 받는다.
import { useEffect } from 'react'
import { gb } from '../../../shared/format.js'
import Radio from './Radio.jsx'
import { secondaryButton } from './ui.js'

export default function AddModelDialog({ repo, onRepo, onFind, files = [], picked, onPick, message, error, blocked, onDownload, onCancel }) {
  useEffect(() => {
    const close = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onCancel])
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <form
        aria-labelledby="add-model-title"
        aria-modal="true"
        role="dialog"
        className="w-[560px] max-w-[calc(100vw-32px)] max-h-[calc(100dvh-32px)] bg-[#ffffff] rounded-[8px] shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-7 flex flex-col gap-5 text-on-surface"
        onSubmit={(e) => (e.preventDefault(), onFind())}
      >
        <h2 className="font-headline-lg text-headline-lg text-on-surface tracking-tight" id="add-model-title">모델 직접 추가</h2>
        <div className="flex flex-col gap-2">
          <label className="font-body-sm text-body-sm font-medium text-on-surface" htmlFor="repo-url-input">저장소 주소</label>
          <div className="flex items-center gap-2">
            <input
              className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-outline-variant bg-surface-container-lowest font-body-sm text-body-sm text-on-surface focus:outline-none focus:border-[#1f6b4f]"
              id="repo-url-input"
              type="text"
              placeholder="조직/저장소-GGUF"
              value={repo}
              onChange={(e) => onRepo(e.target.value)}
              autoFocus={!repo}
            />
            <button className={`${secondaryButton} shrink-0`} type="submit">파일 찾기</button>
          </div>
        </div>
        {message && <p role="status" className={`font-body-sm text-body-sm ${error ? 'text-tertiary' : 'text-on-surface-variant'}`}>{message}</p>}
        {files.length > 0 && (
          <div className="min-h-0 overflow-y-auto border-t border-outline-variant/60">
          <fieldset aria-label="GGUF 파일 목록" className="flex flex-col">
              {files.map((f) => (
                <label key={f.name} className="relative flex shrink-0 items-center justify-between gap-4 py-3 border-b border-outline-variant/60 cursor-pointer hover:bg-surface-container-low/50 transition-colors">
                  <span className="flex items-center gap-3 min-w-0">
                    <Radio name="gguf-file" value={f.name} checked={f.name === picked} onChange={() => onPick(f.name)} />
                    <span className="font-body-sm text-body-sm font-medium text-on-surface anywhere">{f.name}</span>
                  </span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant tabular-nums shrink-0">{gb(f.size)}</span>
                </label>
              ))}
            </fieldset>
          </div>
        )}
        <p className="font-body-sm text-body-sm text-on-surface-variant">직접 추가한 모델은 동작을 보증하지 않습니다. 라이선스는 저장소에서 확인하세요.</p>
        <div className="flex items-center justify-end gap-2.5 pt-1">
          <button className={secondaryButton} type="button" onClick={onCancel}>취소</button>
          <button className="px-5 py-2 rounded-lg bg-[#1f6b4f] text-on-primary font-body-sm text-body-sm font-medium hover:bg-primary transition-colors" type="button" disabled={!picked || blocked} onClick={onDownload}>
            내려받기
          </button>
        </div>
      </form>
    </div>
  )
}
