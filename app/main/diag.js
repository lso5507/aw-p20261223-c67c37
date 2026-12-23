// 진단 정보. 대화 내용은 받지 않으며, 로그에서는 장치·오류 줄만 골라 사용자 폴더 경로를 가린다.
const KEEP = /load_backend|device_info|common_param:\s+-\s|(Vulkan|MTL|Metal|GPU)|buffer size|offloaded|model loaded|\sE\s|error|failed/i

export function filterLog(lines, homeDir, limit = 40) {
  const seen = new Set()
  const kept = lines.filter((line) => {
    if (!KEEP.test(line) || /"content"|prompt:|llama_model_loader/i.test(line)) return false
    // 층마다 반복되는 버퍼 줄은 종류별로 한 번만 남긴다.
    const buffer = /(\S+) model buffer size/.exec(line)?.[1]
    if (!buffer) return true
    if (seen.has(buffer)) return false
    seen.add(buffer)
    return true
  })

  const picked = kept.length > limit ? [...kept.slice(0, limit / 2), '...', ...kept.slice(-limit / 2)] : kept
  return picked.map((line) => {
    let out = line
    if (homeDir) out = out.split(homeDir).join('~').split(homeDir.replaceAll('\\', '/')).join('~')
    return out.slice(0, 200)
  })
}

export function buildDiagnostics(info) {
  const speed = info.speeds.length
    ? info.speeds.map((s) => `  ${s}`).join('\n')
    : '  아직 답을 받지 않음'
  return [
    `앱 ${info.appVersion} (llama.cpp ${info.llamaTag})`,
    `OS ${info.os}`,
    `CPU ${info.cpu}`,
    `메모리 ${info.memoryGB}GB (남음 ${info.freeGB}GB)`,
    `모델 ${info.model}`,
    `GPU 사용 설정 ${info.useGpu ? '켬' : '끔'} / 실제 장치 ${info.device}`,
    `모델 여는 시간 ${info.loadSeconds}`,
    `최근 속도`,
    speed,
    `장치 목록`,
    ...info.devices.split('\n').map((l) => `  ${l.trim()}`),
    `마지막 오류 ${info.lastError ?? '없음'}`,
    `모델 서버 기록`,
    ...info.log.map((l) => `  ${l}`),
  ].join('\n')
}
