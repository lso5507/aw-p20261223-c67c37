// 오류·빈 상태 화면과 자동 스크롤(C1), 진단 정보(M2), 로컬 접속·종료(P1) 확인. 개발 서버(Linux)용.
// 사용: npm run build:ui && LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh \
//       xvfb-run -a -s "-screen 0 1600x1200x24" node scripts/states.mjs <빈 데이터 폴더> <캡처 폴더> <E2B GGUF>
// 내려받기 실패는 메인 프로세스의 net.fetch를 바꿔 만든다. 모델 실행과 파일 확인은 실제로 한다.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { linkSync, mkdirSync, readFileSync, statSync, truncateSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { findModel } from '../shared/catalog.js'
import { driver, electronPath, root } from './app-driver.mjs'

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
const data = path.resolve(process.argv[2])
const shots = path.resolve(process.argv[3])
const e2b = findModel('gemma4-e2b')
assert.equal(statSync(process.argv[4]).size, e2b.size, 'E2B 파일이 아닙니다')
const { launch, size, shoot, report } = driver(data, shots)
const containers = () => execFileSync('docker', ['ps', '-q', '--filter', 'ancestor=ghcr.io/ggml-org/llama.cpp:server']).toString().split('\n').filter(Boolean)
assert.equal(containers().length, 0, '시작 전에 llama 컨테이너가 없어야 한다')

let { app, page } = await launch()
const button = (name, options) => page.getByRole('button', { name, ...options }).filter({ visible: true })
const text = (value) => page.getByText(value).filter({ visible: true }).first()
const stubFetch = (kind) =>
  app.evaluate(({ net }, kind) => {
    net.realFetch ??= net.fetch
    net.fetch = async (url) => {
      if (kind === 'offline') throw new Error('offline')
      if (kind === 'hf') {
        if (url.includes('/tree/')) return Response.json([{ type: 'file', path: 'broken-q4.gguf', size: 1000, lfs: { oid: '0'.repeat(64), size: 1000 } }])
        if (url.includes('/api/models/')) return Response.json({ sha: 'a'.repeat(40), cardData: { license: 'apache-2.0' } })
        return new Response(new Uint8Array(1000))
      }
      let left = 40
      return new Response(
        new ReadableStream({
          pull(c) {
            if (left-- > 0) return c.enqueue(new Uint8Array(4 * 1024 * 1024))
            c.error(Object.assign(new Error(kind), kind === 'disk' && { code: 'ENOSPC' }))
          },
        }),
      )
    }
  }, kind)

// 메모리 부족 확인 (이 서버 23GB, 26B는 32GB 이상)
await page.locator('label', { hasText: 'Gemma 4 26B-A4B' }).click()
await button('모델 내려받기').click()
await text('이 PC에서는 열리지 않거나 아주 느릴 수 있습니다.').waitFor()
await shoot(app, page, 'state-memory-short')

// 연결할 수 없음 → 끊김 → 취소 → 공간 부족
await page.locator('label', { hasText: 'Gemma 4 E2B' }).click()
await stubFetch('offline')
await button('모델 내려받기').click()
await text('연결할 수 없습니다.').waitFor()
await shoot(app, page, 'state-offline')
await stubFetch('cut')
await button('이어 받기').click()
await text('연결이 끊겼습니다.').waitFor({ timeout: 60000 })
await shoot(app, page, 'state-net-cut')
await button('취소').click()
await stubFetch('disk')
await button('모델 내려받기').click()
await text('저장 공간이').waitFor({ timeout: 60000 })
await shoot(app, page, 'state-disk-full')
await button('취소').click()

// 파일 손상 (직접 추가한 가짜 저장소의 해시 불일치)
await stubFetch('hf')
await button('Hugging Face에서 추가').click()
const dialog = page.getByRole('dialog')
await dialog.getByLabel('저장소 주소').fill('test/broken-GGUF')
await dialog.getByRole('button', { name: '파일 찾기' }).click()
await dialog.getByText('broken-q4.gguf').click()
await dialog.getByRole('button', { name: '내려받기' }).click()
await text('받은 파일이 원본과 다릅니다.').waitFor()
await shoot(app, page, 'state-corrupt')
await button('취소').click()
await button('broken-q4 목록에서 빼기').click()
await page.getByRole('alertdialog').getByRole('button', { name: '목록에서 빼기' }).click()
await app.evaluate(({ net }) => (net.fetch = net.realFetch))

// 확인 중: 다 받은 .part를 두면 받지 않고 SHA-256만 확인한다.
const dir = path.join(data, 'models', e2b.key)
mkdirSync(dir, { recursive: true })
linkSync(process.argv[4], path.join(dir, `${e2b.file}.part`))
await app.close()
;({ app, page } = await launch())
await page.locator('label', { hasText: 'Gemma 4 E2B' }).click()
await button('이어 받기').click()
await text('파일을 확인하는 중').waitFor()
await page.screenshot({ path: path.join(shots, 'state-verifying-1280.png') })
await button('이 모델 사용').waitFor({ timeout: 300000 })
await button('이 모델 사용').click()
const ready = () => text('· 준비됨').waitFor({ timeout: 300000 })
await ready()

// P1: 127.0.0.1에서만 듣고, 키가 없으면 거절한다.
assert.equal(containers().length, 1)
const [info] = JSON.parse(execFileSync('docker', ['inspect', containers()[0]]).toString())
const port = Number(info.Args[info.Args.indexOf('--port') + 1])
assert.equal(info.Args[info.Args.indexOf('--host') + 1], '127.0.0.1')
const key = info.Config.Env.find((e) => e.startsWith('LLAMA_API_KEY=')).slice(14)
assert.equal(key.length, 48)
const status = (headers) => fetch(`http://127.0.0.1:${port}/props`, { headers }).then((r) => r.status)
assert.equal(await status({}), 401)
assert.equal(await status({ Authorization: `Bearer ${key}` }), 200)
console.log('P1: 127.0.0.1, 키 없이 401, 키 있으면 200')
// 중복 실행 차단: 두 번째 실행은 스스로 끝난다.
const second = spawn(electronPath, [root, '--no-sandbox'], { env: { ...process.env, MALDONGMU_DATA: data }, stdio: 'ignore' })
const code = await new Promise((resolve) => {
  const timer = setTimeout(() => (second.kill('SIGKILL'), resolve('timeout')), 20000)
  second.on('exit', (c) => (clearTimeout(timer), resolve(c)))
})
assert.equal(code, 0, '두 번째 실행은 바로 끝나야 한다')
assert.equal(containers().length, 1)
console.log('P1: 두 번째 실행 차단')

// C1: 답이 쓰이는 동안 위로 올리면 따라가지 않고, 맨 아래로 내리면 다시 따라간다.
const input = page.getByRole('textbox', { name: '메시지' })
await size(app, page, 720, 560)
await input.fill('error failed GPU 비밀낱말입니다. 한국의 사계절을 계절마다 아주 길고 자세하게 설명해 줘')
await input.press('Enter')
const scroller = page.locator('article').first().locator('..')
const at = () => scroller.evaluate((el) => ({ top: el.scrollTop, height: el.scrollHeight, below: el.scrollHeight - el.scrollTop - el.clientHeight }))
const grow = async (px) => {
  const from = (await at()).height
  await page.waitForFunction((min) => document.querySelector('article').parentElement.scrollHeight > min, from + px, { timeout: 300000 })
}
await page.locator('article .md p').first().waitFor({ timeout: 300000 })
await grow(200)
assert.ok((await at()).below < 40, '쓰는 동안 맨 아래를 따라간다')
await scroller.hover()
await page.mouse.wheel(0, -120)
await page.waitForTimeout(300)
const up = await at()
await grow(100)
assert.equal((await at()).top, up.top, '위로 올리면 자동 스크롤이 멈춘다')
await page.screenshot({ path: path.join(shots, 'state-scroll-stopped-720.png') })
await page.mouse.wheel(0, 100000)
await page.waitForTimeout(300)
await grow(60)
assert.ok((await at()).below < 40, '맨 아래로 내리면 다시 따라간다')
// 쓰는 중에 창 크기를 바꿔도 맨 아래를 놓치지 않는다.
for (const [w, h] of [[1440, 900], [720, 560], [1280, 1024], [720, 560]]) {
  await size(app, page, w, h)
  assert.ok((await at()).below < 40, `${w}x${h}로 바꾼 뒤 맨 아래 (${JSON.stringify(await at())})`)
}
console.log('C1: 위로 올리면 멈춤, 내리면 다시 따라감, 창 크기 변경 뒤 맨 아래 유지')
if (await button('답 멈추기').isVisible()) await button('답 멈추기').click()
await page.locator('article [data-meta]').waitFor()
// 답이 끝난 뒤 창을 바꿔도 같다.
for (const [w, h] of [[1440, 900], [720, 560]]) {
  await size(app, page, w, h)
  assert.ok((await at()).below < 40, `끝난 뒤 ${w}x${h}`)
}
await size(app, page, 1280, 860)

// M2: 멈춘 답은 속도를 남기지 않으므로 끝까지 받은 답을 하나 만든다.
await input.fill('한 낱말로만 답해 줘. 하늘은 무슨 색이야?')
await input.press('Enter')
await page.locator('article [data-meta]').nth(1).waitFor({ timeout: 300000 })

await button('모델·정보').click()
assert.ok(await text(`말동무 ${version} 시험판`).isVisible())
await shoot(app, page, 'info-panel')
await button('진단 정보 복사').click()
await text('복사했습니다').waitFor({ timeout: 30000 })
const diag = await app.evaluate(({ clipboard }) => clipboard.readText())
for (const part of [new RegExp(`^앱 ${version.replaceAll('.', '\\.')}`), /\nOS /, /\n메모리 \d+GB/, /\n모델 Gemma 4 E2B/, /실제 장치 /, /토큰\/초/]) assert.match(diag, part)
for (const secret of ['비밀낱말', '사계절', key]) assert.ok(!diag.includes(secret), '진단 정보에 대화나 키가 없어야 한다')
console.log('M2: 항목 있음, 대화·키 없음\n' + diag.split('\n').slice(0, 9).join('\n'))
await button('닫기').click()

// 큰 파일이 열리지 않을 때의 메모리 안내 (30GB 크기의 빈 파일)
const huge = path.join(data, '큰 모델.gguf')
writeFileSync(huge, 'GGUF')
truncateSync(huge, 30e9)
await app.evaluate(({ dialog }, f) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), huge)
await button('모델·정보').click()
await button('모델 고르기').click()
await button('PC의 파일 불러오기').click()
await button('큰 모델 사용').click()
await text('이 PC의 메모리가 부족할 수 있습니다.').waitFor({ timeout: 120000 })
// 앞에서 복사한 알림(4초)이 사라진 뒤에 찍는다.
await page.getByText('복사했습니다').waitFor({ state: 'detached' })
await shoot(app, page, 'state-open-failed-memory')

// P1: 앱을 닫으면 모델 서버도 끝난다. 열린 모델이 있는 상태에서 확인한다.
await button('다른 모델 고르기').click()
await button('Gemma 4 E2B 사용').click()
await ready()
assert.equal(containers().length, 1)
await app.close()
assert.equal(containers().length, 0, '앱을 닫으면 llama-server가 끝난다')
console.log('P1: 종료 뒤 llama-server 없음')
report(path.join(root, '..', 'docs', 'craft', 'audit', 'states.json'))
