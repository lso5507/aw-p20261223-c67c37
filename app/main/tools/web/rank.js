// 긴 본문에서 질문과 가까운 문단을 고른다. 약 300자 묶음의 두 글자 겹침으로 점수를 매기고 원래 순서로 잇는다.
const CHUNK = 300

export function chunks(text) {
  const out = []
  let current = ''
  for (let line of text.split('\n')) {
    while (line.length > CHUNK * 2) {
      if (current) out.push(current)
      current = ''
      out.push(line.slice(0, CHUNK))
      line = line.slice(CHUNK)
    }
    if (current && current.length + line.length > CHUNK) {
      out.push(current)
      current = ''
    }
    current = current ? `${current}\n${line}` : line
  }
  if (current) out.push(current)
  return out
}

const pairs = (text) => {
  const found = new Set()
  for (const word of text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) for (let i = 0; i < word.length - 1; i++) found.add(word.slice(i, i + 2))
  return found
}

/** 토큰 상한에 맞춰 앞에서부터 자른다. */
export async function trimTo(text, limit, count) {
  let out = text
  for (let n = await count(out); n > limit && out; n = await count(out)) {
    out = out.slice(0, Math.floor((out.length * limit * 0.97) / n))
    if (/[\uD800-\uDBFF]$/.test(out)) out = out.slice(0, -1)
  }
  return out
}

export async function pickPassages(text, question, limit, count) {
  if ((await count(text)) <= limit) return text
  const wanted = pairs(question)
  const list = chunks(text).map((part, at) => ({ part, at, score: [...pairs(part)].filter((p) => wanted.has(p)).length }))
  const chosen = []
  let used = 0
  for (const item of [...list].sort((a, b) => b.score - a.score || a.at - b.at)) {
    const size = (await count(item.part)) + 1
    if (used + size > limit) continue
    chosen.push(item)
    used += size
  }
  if (!chosen.length) return trimTo(text, limit, count)
  return chosen.sort((a, b) => a.at - b.at).map((c) => c.part).join('\n')
}
