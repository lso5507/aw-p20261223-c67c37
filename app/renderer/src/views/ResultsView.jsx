// S3 결과. docs/design/screens/results.html 이식. 값은 모두 props로 받는다.
import { tpsLabel } from '../../../shared/format.js'

const th = 'py-3.5 font-body-sm text-body-sm font-medium text-on-surface-variant'
// 좁은 창에서는 열 간격과 숫자 크기를 줄여 가로로 넘치지 않게 한다.
const num = 'py-5 font-headline-lg text-headline-lg text-right tabular-nums max-[999px]:text-[18px] max-[999px]:px-2'
const footerButton = 'px-5 py-2.5 rounded-lg font-body-md text-body-md font-medium transition-colors duration-150 focus:outline-none focus:ring-2'

export default function ResultsView({ rows, asked, note, onBack, onSave }) {
  return (
    <div className="bg-surface-container-low text-on-surface font-body-md text-body-md h-screen w-screen overflow-y-auto flex p-space-xl antialiased selection:bg-primary-fixed selection:text-on-primary-fixed">
      <main className="w-full max-w-[960px] m-auto bg-surface-container-lowest border border-outline-variant rounded-lg shadow-sm px-12 py-12 max-[999px]:px-5 max-[999px]:py-6">
        <header className="pb-space-lg border-b border-primary-container/15 flex items-baseline justify-between">
          <div>
            <h1 className="font-headline-lg text-headline-lg text-on-surface tracking-tight">결과</h1>
            {rows.length > 0 && <p className="mt-space-xs font-body-md text-body-md text-on-surface-variant">{asked < 20 ? `${asked}/20` : asked}번 물었습니다</p>}
          </div>
        </header>
        <section className="mt-space-xl">
          {rows.length === 0 ? (
            <p className="py-8 text-on-surface-variant">아직 채점한 답이 없습니다. 답 아래에서 괜찮음이나 별로를 눌러 주세요.</p>
          ) : (
            <div className="w-full overflow-x-auto border-t border-b border-primary-container/15">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-primary-container/15 bg-surface/60">
                    <th className={`${th} pr-4`} scope="col">모델</th>
                    {['질문 수', '괜찮음 / 별로', '괜찮음 비율', '평균 첫 글자'].map((label) => (
                      <th key={label} className={`${th} px-4 max-[999px]:px-2 text-right`} scope="col">{label}</th>
                    ))}
                    <th className={`${th} pl-4 max-[999px]:pl-2 text-right`} scope="col">평균 속도</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-primary-container/15">
                  {rows.map((r, i) => {
                    const tone = r.asked ? 'text-on-surface' : 'text-on-surface-variant'
                    const graded = r.good + r.bad
                    return (
                      <tr key={r.key ?? r.name} className="transition-colors duration-150 hover:bg-surface-container-low/50">
                        <td className={`py-5 pr-4 font-body-md text-body-md anywhere ${tone} ${i === 0 && r.asked ? 'font-medium' : ''}`}>{r.name}</td>
                        <td className={`${num} px-4 ${tone}`}>{r.asked}</td>
                        <td className={`${num} px-4 whitespace-nowrap ${tone}`}>
                          {graded ? (
                            <>
                              <span className="text-primary-container">○</span> {r.good} <span className="text-error">/</span> {r.bad}
                            </>
                          ) : '-'}
                        </td>
                        <td className={`${num} px-4 ${tone}`}>{graded ? `${Math.round((r.good / graded) * 100)}%` : '-'}</td>
                        <td className={`${num} px-4 ${tone}`}>{Number.isFinite(r.firstMs) ? `${(r.firstMs / 1000).toFixed(1)}초` : '-'}</td>
                        <td className={`${num} pl-4 ${tone}`}>{tpsLabel(r.tps)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <footer className="mt-space-xl pt-space-md flex items-center justify-between flex-wrap gap-space-md">
          <p role="status" className="flex-[1_1_240px] min-w-0 font-body-sm text-body-sm text-on-surface-variant anywhere">{note ?? '대화와 채점은 이 PC에 저장됩니다. 웹 검색을 쓰면 검색어가 밖으로 나가고, 열어 본 사이트에 이 PC의 IP가 남습니다.'}</p>
          <div className="flex items-center gap-3 shrink-0 ml-auto">
            <button className={`${footerButton} border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low focus:ring-primary-container/30`} type="button" onClick={onBack}>대화로 돌아가기</button>
            <button className={`${footerButton} bg-primary-container text-on-primary hover:bg-primary focus:ring-primary-container/40`} type="button" onClick={onSave} disabled={!rows.length}>파일로 저장</button>
          </div>
        </footer>
      </main>
    </div>
  )
}
