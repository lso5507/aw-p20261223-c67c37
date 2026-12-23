// 모델 크기는 배포처 표기와 같게 10^9 바이트를 1GB로 쓴다.
export const gb = (bytes, digits = 2) => `${(bytes / 1e9).toFixed(digits)}GB`

export function speedLine(firstMs, tps) {
  const first = Number.isFinite(firstMs) ? `${(firstMs / 1000).toFixed(1)}초` : '-'
  const speed = Number.isFinite(tps) && tps > 0 ? `${tps >= 10 ? Math.round(tps) : tps.toFixed(1)}토큰/초` : '-'
  return `첫 글자 ${first} · ${speed}`
}

export function remaining(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '남은 시간 계산 중'
  if (seconds < 60) return '1분 미만 남음'
  if (seconds < 3600) return `약 ${Math.ceil(seconds / 60)}분 남음`
  return `약 ${Math.floor(seconds / 3600)}시간 ${Math.ceil((seconds % 3600) / 60)}분 남음`
}
