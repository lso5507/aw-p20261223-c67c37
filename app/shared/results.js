// 모델별 결과 집계와 저장 파일. 화면(결과, 이번 채점)과 저장 파일이 같은 계산을 쓴다.
import { averageSpeed, speedLine, tpsLabel } from './format.js'
import { problemOf, recordLines } from './search.js'

const answersOf = (conversations) => conversations.flatMap((c) => c.messages).filter((m) => m.role === 'assistant')
const answered = (m) => m.status === 'done' || m.status === 'stopped'

export function modelStats(conversations, key) {
  const mine = answersOf(conversations).filter((m) => m.model === key && answered(m))
  return {
    asked: mine.length,
    good: mine.filter((m) => m.grade === 'good').length,
    bad: mine.filter((m) => m.grade === 'bad').length,
    // 파일 등 자료를 넣은 답은 입력이 길어 속도 평균에서 뺀다.
    ...averageSpeed(mine.filter((m) => !m.record)),
  }
}

/** 채점이 하나도 없으면 빈 목록. 있으면 물어본 모델과 받아 둔 모델을 물어본 순으로 보인다. */
export function resultRows(conversations, models = []) {
  const answers = answersOf(conversations).filter(answered)
  if (!answers.some((m) => m.grade)) return []
  const names = new Map(answers.map((m) => [m.model, m.modelName]))
  for (const m of models) if (m.installed) names.set(m.key, m.name)
  return [...names]
    .map(([key, name]) => ({ key, name, ...modelStats(conversations, key) }))
    .sort((a, b) => b.asked - a.asked)
}

export const askedCount = (conversations) => answersOf(conversations).filter(answered).length

const percent = (r) => (r.good + r.bad ? `${Math.round((r.good / (r.good + r.bad)) * 100)}%` : '-')
const seconds = (ms) => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)}초` : '-')
const GRADE = { good: '괜찮음', bad: '별로' }

export function exportText(conversations, models = [], now = new Date()) {
  const rows = resultRows(conversations, models)
  const lines = [`# 말동무 결과 (${now.toLocaleString('ko-KR')})`, '', `물어본 횟수 ${askedCount(conversations)}`, '']
  if (rows.length) {
    lines.push('| 모델 | 질문 수 | 괜찮음 | 별로 | 괜찮음 비율 | 평균 첫 글자 | 평균 속도 |', '|---|---|---|---|---|---|---|')
    for (const r of rows) {
      lines.push(`| ${r.name.replaceAll('|', '\\|')} | ${r.asked} | ${r.good} | ${r.bad} | ${percent(r)} | ${seconds(r.firstMs)} | ${tpsLabel(r.tps)} |`)
    }
    lines.push('')
  }
  // 오래된 대화부터 적는다.
  for (const c of [...conversations].reverse()) {
    lines.push(`## ${c.title}`, '')
    for (const m of c.messages) {
      if (m.role === 'user') {
        lines.push('### 질문', '', m.content, '')
        continue
      }
      const meta = [m.modelName]
      if (answered(m)) meta.push(speedLine(m.firstMs, m.tps))
      if (m.status === 'stopped') meta.push('멈춤')
      if (m.status === 'error') meta.push('답을 끝까지 받지 못함')
      meta.push(`채점: ${GRADE[m.grade] ?? '-'}`)
      const content = m.status === 'failed' ? problemOf(m.problem).message : m.content || '-'
      const ran = recordLines(m.record).map((line) => `- ${line}`)
      const sources = (m.record?.sources ?? []).map((s) => `- ${s.title} <${s.url}> (${s.body ? '본문' : '발췌만'})`)
      lines.push(`### 답 (${meta.join(', ')})`, '', ...(ran.length ? [...ran, ''] : []), content, '')
      if (sources.length) lines.push(`답에 넣은 자료 ${sources.length}건`, '', ...sources, '')
    }
  }
  return lines.join('\n')
}
