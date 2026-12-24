// robots.txt(RFC 9309). 앱 이름 묶음이 있으면 그것을, 없으면 * 묶음을 따른다. 가장 긴 규칙이 이기고 같으면 허용이다.
export function robotsAllows(text, path, agent = 'maldongmu') {
  const groups = []
  let group = null
  let collecting = false
  for (const raw of String(text).split(/\r?\n/)) {
    const [, field, value] = /^\s*([A-Za-z-]+)\s*:\s*([^#]*)/.exec(raw) ?? []
    if (!field) continue
    const name = field.toLowerCase()
    if (name === 'user-agent') {
      if (!collecting) groups.push((group = { agents: [], rules: [] }))
      group.agents.push(value.trim().toLowerCase())
      collecting = true
    } else if (name === 'allow' || name === 'disallow') {
      collecting = false
      if (group && value.trim()) group.rules.push({ allow: name === 'allow', pattern: value.trim() })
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
