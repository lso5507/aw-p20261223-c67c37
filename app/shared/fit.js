// 메모리 판정. 권장 이상 "맞음", 최소 이상 "빠듯함", 미만 "부족" (DESIGN.md 9절, 추정치).
export const toGB = (bytes) => Math.round(bytes / 1024 ** 3)

export function fitOf(memoryGB, model) {
  if (memoryGB >= model.memRecommended) return 'ok'
  if (memoryGB >= model.memMinimum) return 'tight'
  return 'short'
}

export const recommendedKey = (memoryGB) => (memoryGB <= 8 ? 'gemma4-e2b' : 'gemma4-e4b')
