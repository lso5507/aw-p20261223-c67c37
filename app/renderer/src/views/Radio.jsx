// 시안의 라디오. 시안 HTML은 가운데 점이 보이지 않아 점까지 켜지게 고쳤다(docs/design/screens.md 처리 방침).
export default function Radio({ className = '', ...input }) {
  return (
    <>
      <input className="sr-only peer" type="radio" {...input} />
      <span
        aria-hidden="true"
        className={`${className} w-4 h-4 rounded-full border border-outline peer-checked:border-[#1f6b4f] peer-checked:[&>span]:opacity-100 peer-focus-visible:ring-2 peer-focus-visible:ring-[#1f6b4f] peer-focus-visible:ring-offset-2 flex items-center justify-center shrink-0`}
      >
        <span className="w-2 h-2 rounded-full bg-[#1f6b4f] opacity-0" />
      </span>
    </>
  )
}
