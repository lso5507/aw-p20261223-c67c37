// 대화상자 틀. 창보다 길면 안에서 스크롤하고, Esc로 닫으며 포커스를 안에 둔다.
import { useEffect, useRef } from 'react'

export default function Dialog({ labelledBy, onClose, children }) {
  const box = useRef(null)
  useEffect(() => {
    if (!box.current.contains(document.activeElement)) box.current.querySelector('input:checked, textarea, input, button')?.focus()
  }, [])
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) return onClose()
    if (e.key !== 'Tab') return
    const items = [...box.current.querySelectorAll('input:not(:disabled), textarea, button:not(:disabled)')].filter((el) => el.type !== 'radio' || el.checked)
    const edge = e.shiftKey ? items[0] : items.at(-1)
    if (document.activeElement !== edge) return
    e.preventDefault()
    ;(e.shiftKey ? items.at(-1) : items[0]).focus()
  }
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onKeyDown={onKeyDown} className="w-[520px] max-w-full max-h-full overflow-y-auto bg-surface-container-lowest text-on-surface rounded-lg shadow-[0_12px_32px_rgba(0,0,0,0.12)] p-7 flex flex-col gap-5">
        {children}
      </div>
    </div>
  )
}
