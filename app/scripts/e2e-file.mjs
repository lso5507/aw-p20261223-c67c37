// 파일 첨부를 실제 앱 + 실제 모델로 확인한다. 개발 서버(Linux)용.
// 사용: npm run build:ui && LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh \
//       xvfb-run -a -s "-screen 0 1600x1200x24" node scripts/e2e-file.mjs <빈 데이터 폴더> <캡처 폴더> <E2B GGUF>
// 데이터 폴더와 GGUF는 같은 파일 시스템에 둔다(하드 링크).
import assert from 'node:assert/strict'
import { linkSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { findModel } from '../shared/catalog.js'
import { driver, root } from './app-driver.mjs'

const data = path.resolve(process.argv[2])
const shots = path.resolve(process.argv[3])
const model = findModel('gemma4-e2b')
mkdirSync(path.join(data, 'models', model.key), { recursive: true })
linkSync(process.argv[4], path.join(data, 'models', model.key, model.file))
writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ selected: model.key, useGpu: false }))
const { launch, shoot, report } = driver(data, shots)

const filler = (n) => Array.from({ length: n }, (_, i) => `${i + 1}. 이 문단은 사무실 운영 안내입니다. 비품은 쓰고 나면 제자리에 두고, 회의실은 미리 예약해 주세요.`).join('\n\n')
const long = path.join(data, '사내 안내 긴 문서.txt')
writeFileSync(long, `${filler(200)}\n\n비상 연락 암호는 "파란고래"입니다.\n\n${filler(5)}\n`)

let { app, page } = await launch()
const button = (name, options) => page.getByRole('button', { name, ...options }).filter({ visible: true })
await page.getByText('· 준비됨').filter({ visible: true }).waitFor({ timeout: 300000 })
const pick = async (file) => {
  await app.evaluate(({ dialog }, f) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), file)
  await button('파일 붙이기').click()
}
const input = page.getByRole('textbox', { name: '메시지' })
const ask = async (text, n) => {
  const began = Date.now()
  await input.fill(text)
  await input.press('Enter')
  await page.locator('article [data-meta]').nth(n - 1).waitFor({ timeout: 600000 })
  const answer = await page.locator('article .md').nth(n - 1).innerText()
  console.log(`[${((Date.now() - began) / 1000).toFixed(0)}초] ${text}\n${answer.slice(0, 300)}`)
  return answer
}

// 질문만으로는 들어가지만 웹 자료를 넣을 자리가 없으면, 주소를 열기 전에 알린다.
await input.fill(`https://example.com/ ${'아주 긴 질문입니다. '.repeat(1220)}`)
await input.press('Enter')
await page.getByText('웹 자료를 함께 넣을 수 없습니다').waitFor({ timeout: 60000 })
assert.ok((await input.inputValue()).startsWith('https://example.com/'), '입력한 글은 남는다')
await shoot(app, page, 'file-too-long-web')
await input.fill('')

// 보내지 못하고 글이 되돌아와도 [읽지 않기]는 풀리지 않는다.
await input.fill(`https://a.invalid/ ${'아주 긴 질문입니다. '.repeat(1500)}`)
await button('읽지 않기').click()
await input.press('Enter')
await page.getByText('질문이 너무 깁니다').waitFor({ timeout: 60000 })
assert.ok((await input.inputValue()).startsWith('https://a.invalid/'), '입력한 글은 남는다')
await page.waitForTimeout(500)
assert.equal(await button('읽지 않기').count(), 0, '[읽지 않기] 선택이 남는다')
await input.fill('')

// 끌어다 놓기와 같은 길(preload의 webUtils)로 HWP를 붙인다.
await page.evaluate(() => {
  const picker = Object.assign(document.createElement('input'), { type: 'file', id: 'e2e-drop' })
  picker.hidden = true
  document.body.append(picker)
})
await page.setInputFiles('#e2e-drop', path.join(root, 'test', 'fixtures', '한글 문서.hwp'))
await page.evaluate(() => window.app.attachDropped(null, document.querySelector('#e2e-drop').files[0]))
await page.getByText('전체를 읽었습니다').waitFor({ timeout: 60000 })
await shoot(app, page, 'file-attached')
assert.match(await ask('회의는 언제야?', 1), /화요일/)
await shoot(app, page, 'file-answer')

// 긴 파일: 구간을 골라 묻고 이어 묻는다.
await button('새 대화').click()
await pick(long)
const select = page.getByRole('combobox', { name: '읽을 구간' })
await select.waitFor({ timeout: 120000 })
const count = await select.locator('option').count()
console.log(`구간 ${count}개`)
assert.ok(count >= 2)
await select.selectOption(String(count))
await shoot(app, page, 'file-sections')
assert.match(await ask('이 문서에 적힌 비상 연락 암호가 뭐야?', 1), /파란\s*고래/)
await ask('그 암호를 넣어서 동료에게 보낼 짧은 안내 문장을 써 줘', 2)
await select.selectOption('1')
await ask('이 구간의 내용을 세 줄로 요약해 줘', 3)
await ask('방금 요약을 더 짧게 해 줘', 4)
assert.equal(await page.getByText('답을 끝까지 받지 못했습니다').count(), 0, '문맥 초과가 없어야 한다')

// 긴 질문 하나
await input.fill('아주 긴 질문입니다. '.repeat(1500))
await input.press('Enter')
await page.getByText('질문이 너무 깁니다').waitFor({ timeout: 60000 })
assert.ok((await input.inputValue()).length > 10000, '입력한 글은 남는다')
await shoot(app, page, 'file-too-long')
await input.fill('')

// 읽지 못하는 파일은 앞 파일을 남긴다.
writeFileSync(path.join(data, '발표.pptx'), 'x')
await pick(path.join(data, '발표.pptx'))
await page.getByText('읽을 수 없는 형식입니다').waitFor()
assert.equal(await select.count(), 1)
await shoot(app, page, 'file-error')
await button('닫기').click()

await button('모델·정보').click()
await button('진단 정보 복사').click()
await page.getByText('복사했습니다').waitFor({ timeout: 30000 })
const diag = await app.evaluate(({ clipboard }) => clipboard.readText())
for (const secret of ['파란고래', '비상 연락', '사무실 운영', '사내 안내', '한글 문서', '화요일']) assert.ok(!diag.includes(secret), `진단 정보에 ${secret}`)
const saved = readFileSync(path.join(data, 'history.json'), 'utf8')
assert.ok(saved.includes('사내 안내 긴 문서.txt') && !saved.includes('이 문단은'))

await app.close()
;({ app, page } = await launch())
await page.getByText('파일 내용은 저장하지 않습니다').waitFor({ timeout: 300000 })
await page.getByText('· 준비됨').filter({ visible: true }).waitFor({ timeout: 300000 })
await shoot(app, page, 'file-restarted')
await app.close()
report(path.join(root, '..', 'docs', 'craft', 'audit', 'file.json'))
