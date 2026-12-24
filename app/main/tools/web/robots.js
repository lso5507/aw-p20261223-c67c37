// robots.txt(RFC 9309). 앱 이름 묶음이 있으면 그것을, 없으면 * 묶음을 따른다. 가장 긴 규칙이 이기고 같으면 허용이다.
// 비교 전에 표기를 맞춘다(RFC 9309 2.2.2). 주소에 그대로 못 쓰는 글자는 UTF-8로 인코딩하고,
// 인코딩된 것 중 예약되지 않은 글자는 풀고 나머지는 대문자로 쓴다.
const encode = (char) => [...Buffer.from(char)].map((b) => `%${b.toString(16).padStart(2, '0')}`).join('')
const normalize = (value) =>
  value.replace(/[^\x21-\x7e]|["<>`{}|\\^]/gu, encode).replace(/%([0-9a-f]{2})/gi, (_, hex) => {
    const char = String.fromCharCode(parseInt(hex, 16))
    return /[A-Za-z0-9._~-]/.test(char) ? char : `%${hex.toUpperCase()}`
  })

export function robotsAllows(text, path, agent = 'maldongmu') {
  path = normalize(path)
  const groups = []
  let group = null
  let collecting = false
  for (const raw of String(text).split(/\r\n|\r|\n/)) {
    const [, field, value] = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(raw) ?? []
    if (!field) continue
    const name = field.toLowerCase()
    if (name === 'user-agent') {
      if (!collecting) groups.push((group = { agents: [], rules: [] }))
      group.agents.push(value.trim().toLowerCase())
      collecting = true
    } else if (name === 'allow' || name === 'disallow') {
      collecting = false
      if (group && value.trim()) group.rules.push({ allow: name === 'allow', pattern: normalize(value.trim()) })
    }
  }
  let chosen = groups.filter((g) => g.agents.includes(agent))
  if (!chosen.length) chosen = groups.filter((g) => g.agents.includes('*'))
  let best = { allow: true, length: -1 }
  for (const { allow, pattern } of chosen.flatMap((g) => g.rules)) {
    if (!matches(pattern, path)) continue
    if (pattern.length > best.length || (pattern.length === best.length && allow)) best = { allow, length: pattern.length }
  }
  return best.allow
}

// 정규식을 만들면 * 가 많은 규칙에서 오래 걸릴 수 있어 조각을 차례로 찾는다.
function matches(pattern, path) {
  const end = pattern.endsWith('$')
  const parts = (end ? pattern.slice(0, -1) : pattern).split('*')
  if (!path.startsWith(parts[0])) return false
  let at = parts[0].length
  for (let i = 1; i < parts.length; i++) {
    if (end && i === parts.length - 1) return path.endsWith(parts[i]) && path.length - parts[i].length >= at
    const found = path.indexOf(parts[i], at)
    if (found < 0) return false
    at = found + parts[i].length
  }
  return !end || at === path.length
}
