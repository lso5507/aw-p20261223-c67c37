// 검색 대화상자의 틀(search-settings-v4, query-confirm-v4). 창보다 길면 안에서 스크롤하고, Esc로 닫으며 포커스를 안에 둔다.
import { useEffect, useRef } from 'react'

export default function Dialog({ labelledBy, onClose, className = '', shadow, children }) {
  const box = useRef(null)
  useEffect(() => {
    if (!box.current.contains(document.activeElement)) (box.current.querySelector('input:checked') ?? box.current.querySelector('textarea, input, button'))?.focus()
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
    <div className="fixed inset-0 bg-[rgba(24,28,27,0.4)] flex items-center justify-center z-50 p-4">
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={labelledBy} onKeyDown={onKeyDown} style={{ boxShadow: shadow }} className={`w-[560px] max-h-full overflow-y-auto bg-surface-container-lowest text-on-surface rounded-lg p-6 border border-outline-variant flex flex-col ${className}`}>
        {children}
      </div>
    </div>
  )
}
