// S4 모델·정보. 시안이 없어 DESIGN.md 6·8절대로 오른쪽 420 패널에 대화 화면의 토큰을 쓴다.
import { useEffect, useRef } from 'react'
import { version } from '../../../package.json'
import { PROVIDER_NAMES } from '../../../shared/search.js'
import { secondaryButton } from './ui.js'

const head = 'font-body-sm text-body-sm font-medium text-on-surface-variant'
const section = 'flex flex-col gap-2 pt-6 border-t border-outline-variant'

export default function InfoPanel({ modelName, engine, useGpu, onGpu, onModels, search, onSearchSettings, onOpenData, onDiagnostics, onClose }) {
  const close = useRef(null)
  useEffect(() => close.current.focus(), [])
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 bg-black/20" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="info-title" className="panel-in absolute right-0 top-0 bottom-0 w-[420px] max-w-full overflow-y-auto bg-surface-container-lowest border-l border-outline-variant shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-7 flex flex-col gap-6 text-on-surface">
        <div className="flex items-center justify-between gap-4">
          <h2 id="info-title" className="font-headline-lg text-headline-lg">모델·정보</h2>
          <button ref={close} className={secondaryButton} type="button" onClick={onClose}>닫기</button>
        </div>
        <section className={section}>
          <h3 className={head}>지금 모델</h3>
          <p className="font-body-md text-body-md font-medium anywhere">{modelName ?? '선택 안 함'}</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant anywhere">{engine.status === 'ready' ? `실행 장치: ${engine.device}` : engine.status === 'loading' ? '모델을 여는 중' : engine.status === 'error' ? (engine.crashed ? '모델이 멈췄습니다' : '열기 실패') : '모델을 골라 주세요'}</p>
          <button className={`${secondaryButton} self-start`} type="button" onClick={onModels}>모델 고르기</button>
        </section>
        <section className={section}>
          <label className="flex items-center gap-3 min-h-11 cursor-pointer font-body-md text-body-md">
            <input className="rounded border-outline text-primary-container" type="checkbox" checked={useGpu} disabled={engine.status === 'loading'} onChange={(e) => onGpu(e.target.checked)} />
            GPU 사용
          </label>
          <p className="font-body-sm text-body-sm text-on-surface-variant">바꾸면 모델을 다시 엽니다. 열리지 않으면 꺼 보세요.</p>
        </section>
        {search && (
          <section className={section}>
            <h3 className={head}>웹 검색</h3>
            <p className="font-body-md text-body-md">{search.provider === 'direct' ? '직접 가져오기 (DuckDuckGo)' : PROVIDER_NAMES[search.provider]}</p>
            <button className={`${secondaryButton} self-start`} type="button" onClick={onSearchSettings}>검색 설정</button>
          </section>
        )}
        <section className={section}>
          <h3 className={head}>이 PC의 파일</h3>
          <button className={`${secondaryButton} self-start`} type="button" onClick={onOpenData}>저장 폴더 열기</button>
          <button className={`${secondaryButton} self-start`} type="button" onClick={onDiagnostics}>진단 정보 복사</button>
        </section>
        <section className={section}>
          <h3 className={head}>라이선스</h3>
          <p className="font-body-sm text-body-sm text-on-surface-variant">llama.cpp (MIT), Pretendard와 Gowun Batang (OFL 1.1), Material Symbols (Apache-2.0). 모델의 라이선스는 모델 목록에 적혀 있습니다.</p>
          <p className="font-body-sm text-body-sm text-on-surface-variant tabular-nums">말동무 {version} 시험판</p>
        </section>
      </div>
    </div>
  )
}
