// 지우기 전에 한 번 묻는다. Esc와 [취소]로 닫는다.
import { useEffect } from 'react'
import { primaryButton, secondaryButton } from './ui.js'

export default function ConfirmDialog({ message, action, onConfirm, onCancel }) {
  useEffect(() => {
    const close = (e) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onCancel])
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div role="alertdialog" aria-modal="true" aria-describedby="confirm-message" className="w-[440px] max-w-[calc(100vw-32px)] bg-surface-container-lowest rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-7 flex flex-col gap-6">
        <p id="confirm-message" className="font-body-md text-body-md text-on-surface anywhere">{message}</p>
        <div className="flex justify-end gap-2.5">
          <button autoFocus className={secondaryButton} type="button" onClick={onCancel}>취소</button>
          <button className={primaryButton} type="button" onClick={onConfirm}>{action}</button>
        </div>
      </div>
    </div>
  )
}
