// Linux 패키지 앱을 빈 데이터 폴더로 켜고(본문 추출 포함) 바깥으로 나가는 접속이 0건인지 strace로 본다.
// 창의 webRequest 계수에는 맞춤법 사전 같은 Chromium 자체 접속이 잡히지 않는다.
// 사용: node scripts/check-network.mjs [실행 파일]   (strace, xvfb-run 필요)
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const binary = path.resolve(process.argv[2] ?? path.join(root, 'release', `linux-${process.arch === 'x64' ? '' : `${process.arch}-`}unpacked`, 'maldongmu'))
assert.ok(existsSync(binary), `패키지 앱이 없습니다: ${binary}`)

const dir = mkdtempSync(path.join(os.tmpdir(), '외부접속-'))
const log = path.join(dir, 'strace.log')
const out = path.join(dir, 'smoke.json')
try {
  // xvfb-run은 정리 단계에서 0이 아닌 값을 낼 수 있어, 앱이 결과 파일을 남겼는지로 판단한다.
  spawnSync('xvfb-run', ['-a', 'strace', '-f', '-qq', '-e', 'trace=connect,sendto,sendmsg,sendmmsg', '-o', log, binary, '--no-sandbox'], {
    env: { ...process.env, MALDONGMU_DATA: path.join(dir, 'data'), MALDONGMU_SMOKE: out },
    stdio: 'ignore',
    timeout: 90000,
  })
  assert.ok(existsSync(out), '앱이 검사 결과를 남기지 않았습니다')
  const smoke = JSON.parse(readFileSync(out, 'utf8'))
  const lines = readFileSync(log, 'utf8').split('\n')
  const remote = lines.filter((line) => {
    const address = /inet_addr\("([^"]+)"\)|inet_pton\(AF_INET6, "([^"]+)"/.exec(line)
    const ip = address?.[1] ?? address?.[2]
    return ip && !/^(127\.|::1$|::ffff:127\.|0\.0\.0\.0$|::$)/.test(ip)
  })
  console.log({ calls: lines.length, remote: remote.length, spellcheck: smoke.spellcheck, page: Boolean(smoke.page?.text) })
  if (remote.length) console.log(remote.slice(0, 20).join('\n'))
  assert.ok(smoke.page?.text, '본문 추출을 거치지 않았습니다')
  assert.equal(remote.length, 0, '앱이 외부 주소에 접속했습니다')
} finally {
  rmSync(dir, { recursive: true, force: true })
}
