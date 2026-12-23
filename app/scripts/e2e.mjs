// 실제 앱(Electron) + 실제 llama-server + 실제 모델로 핵심 흐름을 돌리고 화면을 저장한다. 개발 서버(Linux)용.
// 사용: npm run build:ui && LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh \
//       xvfb-run -a -s "-screen 0 1600x1200x24" node scripts/e2e.mjs <데이터 폴더> <캡처 폴더>
// 데이터 폴더가 비어 있으면 E2B(3.35GB)를 실제로 받는다.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const data = path.resolve(process.argv[2])
const shots = path.resolve(process.argv[3])
mkdirSync(shots, { recursive: true })
const errors = []

async function launch() {
  const app = await _electron.launch({
    executablePath: path.join(root, 'node_modules', 'electron', 'dist', 'electron'),
    args: [root, '--no-sandbox'],
    env: { ...process.env, MALDONGMU_DATA: data },
  })
  const page = await app.firstWindow()
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', (e) => errors.push(e.message))
  await page.waitForSelector('h1, textarea')
  await page.evaluate(() => document.fonts.ready)
  return { app, page }
}

const size = async (app, page, width, height) => {
  await app.evaluate(({ BrowserWindow }, s) => BrowserWindow.getAllWindows()[0].setContentSize(...s), [width, height])
  await page.waitForTimeout(300)
}
const shoot = async (app, page, name) => {
  for (const [w, h] of [[1280, 1024], [1440, 900], [720, 560]]) {
    await size(app, page, w, h)
    await page.screenshot({ path: path.join(shots, `${name}-${w}.png`) })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    assert.ok(overflow <= 0, `${name} ${w}: 가로 넘침 ${overflow}px`)
  }
  await size(app, page, 1280, 860)
}

let { app, page } = await launch()
const installed = await page.evaluate(() => window.app.getState().then((s) => s.models.some((m) => m.installed)))
if (!installed) {
  await shoot(app, page, 'models-first')
  await page.locator('label', { hasText: 'Gemma 4 E2B' }).click()
  assert.ok(await page.getByRole('radio', { name: /Gemma 4 E2B/ }).isChecked())
  await page.getByRole('button', { name: '모델 내려받기' }).click()
  for (let i = 0; (await page.evaluate(() => window.app.getState().then((s) => s.download?.received ?? 0))) < 3e8; i++) {
    assert.ok(i < 600, '내려받기가 진행되지 않음')
    await page.waitForTimeout(500)
  }
  await shoot(app, page, 'models-downloading')
  await page.getByRole('button', { name: '일시정지' }).click()
  await page.getByText('일시정지 ·').waitFor()
  await shoot(app, page, 'models-paused')
  await app.close()
  ;({ app, page } = await launch())
  const partial = await page.evaluate(() => window.app.getState().then((s) => s.models.find((m) => m.key === 'gemma4-e2b').partial))
  assert.ok(partial > 3e8, '앱을 다시 켜도 받은 부분이 남아야 한다')
  console.log(`재시작 뒤 남은 부분 ${(partial / 1e9).toFixed(2)}GB`)
  await page.getByRole('button', { name: '이어 받기' }).click()
  await page.getByRole('button', { name: '이 모델 사용' }).waitFor({ timeout: 1200000 })
  await page.getByRole('button', { name: '이 모델 사용' }).click()
} else if (await page.getByRole('button', { name: '이 모델 사용' }).isVisible()) {
  // 받아 두고 아직 고른 적이 없으면 모델 고르기에서 시작한다.
  await page.getByRole('button', { name: '이 모델 사용' }).click()
}

await page.getByText('· 준비됨').filter({ visible: true }).waitFor({ timeout: 300000 })
await shoot(app, page, 'chat-empty')

const input = page.getByRole('textbox', { name: '메시지' })
await input.fill('주말에 비가 오면 집에서 뭐 하면 좋을까? 세 가지만 알려 줘')
await input.evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, keyCode: 229, bubbles: true })))
await page.waitForTimeout(300)
assert.equal(await page.locator('[data-mine]').count(), 0, '조합 중 Enter는 전송하지 않는다')
await input.press('Shift+Enter')
assert.equal(await page.locator('[data-mine]').count(), 0, 'Shift+Enter는 전송하지 않는다')
await input.press('Enter')
await page.getByRole('button', { name: '답 멈추기' }).waitFor()
await page.waitForFunction(() => document.querySelector('article .md')?.innerText.length > 40, null, { timeout: 300000 })
await shoot(app, page, 'chat-writing')
await page.locator('article [data-meta]').first().waitFor({ timeout: 300000 })
console.log('답:', (await page.locator('article .md').innerText()).slice(0, 400))
console.log('속도:', await page.locator('article [data-meta]').innerText())

await input.fill('그중 첫 번째를 더 자세히 알려 줘')
await page.getByRole('button', { name: '보내기' }).click()
await page.waitForFunction(() => document.querySelectorAll('article .md')[1]?.innerText.length > 20, null, { timeout: 300000 })
await page.getByRole('button', { name: '답 멈추기' }).click()
await page.locator('article').nth(1).getByText('멈춤').waitFor()
console.log('멈춘 답:', (await page.locator('article .md').nth(1).innerText()).slice(0, 200))
await shoot(app, page, 'chat')

await page.getByRole('button', { name: '모델·정보' }).click()
await shoot(app, page, 'info-panel')
await page.getByRole('button', { name: '진단 정보 복사' }).click()
await page.getByText('복사했습니다').waitFor({ timeout: 30000 })
const report = await app.evaluate(({ clipboard }) => clipboard.readText())
assert.ok(!report.includes('주말에') && !report.includes('자세히'), '진단 정보에 대화가 없어야 한다')
console.log('--- 진단 정보\n' + report)

await page.getByRole('button', { name: '모델 고르기' }).click()
await shoot(app, page, 'models-installed')
await page.getByRole('button', { name: '대화로 돌아가기' }).click()
await page.locator('article').first().waitFor()
assert.equal(await page.locator('article').count(), 2, '화면을 오가도 대화가 남는다')
await page.getByRole('button', { name: '새 대화' }).click()
assert.equal(await page.locator('article').count(), 0)
await page.getByRole('button', { name: /저녁 뭐 먹지/ }).click()
assert.match(await input.inputValue(), /저녁 뭐 먹지/, '예시 질문은 입력창에만 들어간다')
assert.equal(await page.locator('[data-mine]').count(), 0)
await app.close()
console.log('콘솔 오류:', errors.length ? errors : '없음')
