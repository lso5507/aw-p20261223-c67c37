// 실제 앱(Electron) + 실제 llama-server + 실제 모델로 핵심 흐름을 돌리고 화면을 저장한다. 개발 서버(Linux)용.
// 사용: npm run build:ui && LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh \
//       xvfb-run -a -s "-screen 0 1600x1200x24" node scripts/e2e.mjs <데이터 폴더> <캡처 폴더>
// 데이터 폴더가 비어 있으면 E2B(3.35GB)를 실제로 받는다. 데이터 폴더의 대화 기록은 비어 있어야 한다.
// E2E_IMPORT=<다른 GGUF>를 주면 한글 파일명으로 불러와 대화한다. Hugging Face 직접 추가는 실제 저장소(1MB 파일)를 쓴다.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
    const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])
    assert.ok(overflow.every((px) => px <= 0), `${name} ${w}: 창 전체 넘침 ${overflow}px`)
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

const button = (name, options) => page.getByRole('button', { name, ...options }).filter({ visible: true })
const readyModel = () => page.getByText('· 준비됨').filter({ visible: true }).waitFor({ timeout: 300000 })
const answerDone = (n) => page.locator('article [data-meta]').nth(n - 1).waitFor({ timeout: 300000 })
const send = async (text) => {
  await input.fill(text)
  await input.press('Enter')
}
const readJson = (name) => JSON.parse(readFileSync(path.join(data, name), 'utf8'))

// 채점: 누르기, 해제, 저장
const first = page.locator('article').first()
await first.getByRole('button', { name: '괜찮음' }).click()
await page.locator('article').nth(1).getByRole('button', { name: '별로' }).click()
await first.getByRole('button', { name: '괜찮음' }).click()
assert.equal(await first.getByRole('button', { name: '괜찮음' }).getAttribute('aria-pressed'), 'false')
await first.getByRole('button', { name: '괜찮음' }).click()
await page.getByText('○ 1').waitFor()
await page.getByText('/ 1').waitFor()

// 대화 목록: 새 대화, 이전 대화로 돌아가기. 예시 질문은 입력창에만 들어간다.
await button('새 대화').click()
assert.equal(await page.locator('article').count(), 0)
await page.getByRole('button', { name: /저녁 뭐 먹지/ }).click()
assert.match(await input.inputValue(), /저녁 뭐 먹지/, '예시 질문은 입력창에만 들어간다')
assert.equal(await page.locator('[data-mine]').count(), 0)
await input.press('Enter')
await answerDone(1)
await page.getByRole('navigation', { name: '대화 목록' }).getByRole('button').nth(1).click()
assert.equal(await page.locator('article').count(), 2)
await shoot(app, page, 'chat-graded')

// 좁은 창의 대화 목록
await size(app, page, 720, 560)
await button('목록').click()
await page.screenshot({ path: path.join(shots, 'chat-list-720.png') })
await page.getByRole('navigation', { name: '대화 목록' }).filter({ visible: true }).getByRole('button').first().click()
assert.equal(await page.locator('article').count(), 1)
await size(app, page, 1280, 860)

// 결과와 파일 저장
await button('결과 보기').click()
await page.getByRole('cell', { name: 'Gemma 4 E2B' }).waitFor()
await shoot(app, page, 'results')
const saved = path.join(data, '저장한 결과.md')
await app.evaluate(({ dialog }, filePath) => (dialog.showSaveDialog = async () => ({ canceled: false, filePath })), saved)
await button('파일로 저장').click()
await page.getByText('저장했습니다: 저장한 결과.md').waitFor()
const text = readFileSync(saved, 'utf8')
assert.ok(text.includes('주말에 비가 오면') && text.includes('채점: 괜찮음') && text.includes('채점: 별로') && /토큰\/초/.test(text))
console.log('--- 저장 파일 앞부분\n' + text.slice(0, 600))
await button('대화로 돌아가기').click()

// PC의 파일: GGUF가 아니면 거절, 한글 파일명은 불러와 대화
const files = path.join(data, '내 파일')
mkdirSync(files, { recursive: true })
const openDialog = (file) => app.evaluate(({ dialog }, f) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), file)
const toModels = async () => {
  await button('모델·정보').click()
  await button('모델 고르기').click()
  await page.getByRole('heading', { name: '모델 고르기' }).waitFor()
}
await toModels()
writeFileSync(path.join(files, '아님.gguf'), 'hello')
await openDialog(path.join(files, '아님.gguf'))
await button('PC의 파일 불러오기').click()
await page.getByText('GGUF 형식의 파일이 아닙니다.').waitFor()

// 열기 실패 (앞부분만 GGUF인 깨진 파일)
const broken = path.join(files, '깨진 모델.gguf')
writeFileSync(broken, 'GGUF' + 'x'.repeat(100))
await openDialog(broken)
await button('PC의 파일 불러오기').click()
await button('깨진 모델 사용').click()
await page.getByText('이 앱에서 지원하지 않는 모델일 수 있습니다.').waitFor({ timeout: 120000 })
await shoot(app, page, 'chat-open-failed')
await button('GPU 없이 다시 열기').click()
await page.getByText('이 앱에서 지원하지 않는 모델일 수 있습니다.').waitFor({ timeout: 120000 })
await button('다른 모델 고르기').click()
await button('깨진 모델 목록에서 빼기').click()
await shoot(app, page, 'models-confirm')
await page.getByRole('alertdialog').getByRole('button', { name: '목록에서 빼기' }).click()
await button('깨진 모델 사용').waitFor({ state: 'detached' })
assert.ok(existsSync(broken), '원본은 남는다')

if (process.env.E2E_IMPORT) {
  const korean = path.join(files, '한글 모델.gguf')
  linkSync(process.env.E2E_IMPORT, korean)
  await openDialog(korean)
  await button('PC의 파일 불러오기').click()
  await button('한글 모델 사용').waitFor()
  await shoot(app, page, 'models-imported')
  await button('한글 모델 사용').click()
  await readyModel()
  await button('새 대화').click()
  await send('안녕, 너는 어떤 걸 도와줄 수 있어?')
  await answerDone(1)
  console.log('불러온 모델의 답:', (await page.locator('article .md').innerText()).slice(0, 200))

  // 생성 중에 모델 서버가 죽으면 알리고, 다시 연 뒤 [다시 답 받기]
  await send('한국의 사계절을 아주 길게 설명해 줘')
  await page.waitForFunction(() => document.querySelectorAll('article .md')[1]?.innerText.length > 20, null, { timeout: 300000 })
  const container = execFileSync('docker', ['ps', '-q', '--filter', 'ancestor=ghcr.io/ggml-org/llama.cpp:server']).toString().trim()
  execFileSync('docker', ['kill', ...container.split('\n')])
  await page.getByText('답을 끝까지 받지 못했습니다.').waitFor({ timeout: 60000 })
  await page.getByText('모델이 멈췄습니다.').waitFor()
  await shoot(app, page, 'chat-error')
  await button('다시 열기', { exact: true }).click()
  await readyModel()
  await button('다시 답 받기').click()
  await page.getByText('답을 끝까지 받지 못했습니다.').waitFor({ state: 'detached' })
  await page.waitForFunction(() => document.querySelectorAll('article .md')[1]?.innerText.length > 20, null, { timeout: 300000 })
  await button('답 멈추기').click()
  await answerDone(2)

  await button('결과 보기').click()
  assert.equal(await page.getByRole('row').count(), 1 + 1 + 1, '모델별 행 (머리글 + E2B + 불러온 모델)')
  await shoot(app, page, 'results-two-models')
  await button('대화로 돌아가기').click()
}

// Hugging Face 직접 추가 (실제 API, 1MB 파일)
await toModels()
await button('Hugging Face에서 추가').click()
const dialog = page.getByRole('dialog')
const address = dialog.getByLabel('저장소 주소')
const find = async (repo) => {
  await address.fill(repo)
  await dialog.getByRole('button', { name: '파일 찾기' }).click()
}
await find('nobody-zz/none-GGUF')
await dialog.getByText('저장소를 찾을 수 없습니다.').waitFor({ timeout: 30000 })
await find('meta-llama/Llama-3.2-1B-Instruct')
await dialog.getByText('로그인이나 동의가 필요한 저장소는 받을 수 없습니다.').waitFor({ timeout: 30000 })
await shoot(app, page, 'add-model-error')
await find('https://huggingface.co/ggml-org/models')
await dialog.getByText('tinyllamas/stories260K.gguf').waitFor({ timeout: 30000 })
assert.ok(await dialog.getByRole('button', { name: '내려받기' }).isDisabled(), '고르기 전에는 비활성')
await dialog.getByText('tinyllamas/stories260K.gguf').click()
await shoot(app, page, 'add-model-files')
await dialog.getByRole('button', { name: '내려받기' }).click()
await button('stories260K 사용').waitFor({ timeout: 60000 })
await shoot(app, page, 'models-added')
const added = readJson('library.json').models.find((m) => m.custom === 'hf')
const addedFile = path.join(data, 'models', added.key, added.file)
assert.ok(existsSync(addedFile) && /[0-9a-f]{40}/.test(added.url), 'revision 고정 주소로 받는다')
await button('stories260K 삭제').click()
await page.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click()
await button('stories260K 사용').waitFor({ state: 'detached' })
assert.ok(!existsSync(addedFile))

// 재시작 뒤에도 대화와 채점이 남는다
const before = readJson('history.json')
await app.close()
;({ app, page } = await launch())
await page.waitForSelector('h1')
const after = await page.evaluate(() => window.app.getHistory())
assert.deepEqual(after.map((c) => [c.title, c.messages.map((m) => m.grade ?? null)]), before.conversations.map((c) => [c.title, c.messages.map((m) => m.grade ?? null)]))
assert.ok(after.flatMap((c) => c.messages).some((m) => m.grade === 'good'))

// 받은 모델을 지워도 대화는 남는다 (데이터 폴더의 E2B를 지운다)
if (await page.locator('textarea').isVisible()) await toModels()
await button('Gemma 4 E2B 삭제').click()
await page.getByRole('alertdialog').getByRole('button', { name: '지우기' }).click()
await button('Gemma 4 E2B 삭제').waitFor({ state: 'detached' })
assert.ok(!existsSync(path.join(data, 'models', 'gemma4-e2b')))
assert.equal(readJson('history.json').conversations.length, before.conversations.length)
await shoot(app, page, 'models-after-delete')
await app.close()
console.log('콘솔 오류:', errors.length ? errors : '없음')
