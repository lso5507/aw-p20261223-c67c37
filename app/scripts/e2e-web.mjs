// 웹 검색·주소 읽기를 실제 앱 + 실제 모델 + 실제 외부 검색으로 확인한다. 개발 서버(Linux)용.
// 외부 요청은 DuckDuckGo 검색 1회(본문 2쪽), 위키백과 검색 1회, Exa 검색 1회, 주소 읽기 1쪽뿐이다. CI에서 돌리지 않는다.
// E2E_ONLY=local은 1·2(DuckDuckGo, 주소 읽기)를 건너뛴다. 고치고 다시 돌릴 때 같은 요청을 되풀이하지 않는다.
// 사용: npm run build:ui && LLAMA_SERVER_PATH=$PWD/scripts/dev-llama-docker.sh \
//       xvfb-run -a -s "-screen 0 1600x1200x24" node scripts/e2e-web.mjs <빈 데이터 폴더> <캡처 폴더> <E2B GGUF>
import assert from 'node:assert/strict'
import { linkSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { findModel } from '../shared/catalog.js'
import { driver } from './app-driver.mjs'

const data = path.resolve(process.argv[2])
const shots = path.resolve(process.argv[3])
const model = findModel('gemma4-e2b')
mkdirSync(path.join(data, 'models', model.key), { recursive: true })
linkSync(process.argv[4], path.join(data, 'models', model.key, model.file))
const local = process.env.E2E_ONLY === 'local'
writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ selected: model.key, useGpu: false, directAck: local }))
const { launch, shoot, report } = driver(data, shots)

const { app, page } = await launch()
const button = (name, options) => page.getByRole('button', { name, ...options }).filter({ visible: true })
const history = () => page.evaluate(() => window.app.getHistory())
const input = page.getByRole('textbox', { name: '메시지' })
await page.getByText('· 준비됨').filter({ visible: true }).waitFor({ timeout: 300000 })

/** 마지막 답이 끝날 때까지 기다려 돌려준다. */
async function finished(question) {
  const began = Date.now()
  for (;;) {
    const messages = (await history())[0]?.messages ?? []
    if (messages.at(-2)?.content !== question) {
      assert.ok(Date.now() - began < 60000, `보내지지 않았다: ${question}`)
      await page.waitForTimeout(200)
      continue
    }
    const last = messages.at(-1)
    if (last.role === 'assistant' && last.status !== 'writing') {
      const seconds = ((Date.now() - began) / 1000).toFixed(0)
      console.log(`[${seconds}초] ${last.status} ${JSON.stringify(last.problem ?? last.record ?? {}, null, 1)}\n${last.content.slice(0, 400)}`)
      return last
    }
    assert.ok(Date.now() - began < 600000, '답이 끝나지 않았다')
    await page.waitForTimeout(500)
  }
}
const send = async (text) => {
  console.log(`\n> ${text}`)
  await input.fill(text)
  await input.press('Enter')
}
const ask = async (text) => (await send(text), finished(text))

if (!local) {
  // 처음 켜기: 안내 대화상자
  await button('웹 검색 끔').click()
  await page.getByRole('dialog', { name: '검색 설정' }).waitFor()
  await shoot(app, page, 'search-settings')
  await page.locator('label', { hasText: /Exa/ }).click()
  assert.ok(await button('이 도구로 검색 켜기').isDisabled(), '동의 전 Exa')
  await shoot(app, page, 'search-settings-exa')
  await page.locator('label', { hasText: /Tavily/ }).click()
  assert.ok(await button('이 도구로 검색 켜기').isDisabled(), '키 없는 Tavily')
  await page.locator('label', { hasText: /직접 가져오기/ }).click()
  await button('이 도구로 검색 켜기').click()
  await button('웹 검색 켬').waitFor()

  // 1. 직접 가져오기 (W9)
  const direct = await ask('2027년 최저임금 시급은 얼마로 결정됐어?')
  await page.waitForTimeout(500)
  await shoot(app, page, 'search-direct')

  // 출처는 저장된 주소만 기본 브라우저로 연다.
  if (direct.record?.sources.length) {
    await app.evaluate(({ shell }) => {
      globalThis.opened = []
      shell.openExternal = async (url) => void globalThis.opened.push(url)
    })
    await button(direct.record.sources[0].url).click()
    assert.deepEqual(await app.evaluate(() => globalThis.opened), [direct.record.sources[0].url])
  }

  // 2. 주소 읽기 (검색을 켠 채여도 검색하지 않는다)
  const address = 'https://ko.wikipedia.org/wiki/%EB%88%84%EB%A6%AC%ED%98%B8 이 페이지를 두 줄로 요약해 줘'
  await input.fill(address)
  await button('읽지 않기').waitFor()
  await shoot(app, page, 'url-line')
  await input.press('Enter')
  const read = await finished(address)
  assert.equal(read.record?.url, true)
  assert.equal(read.record.search, undefined)
  await shoot(app, page, 'url-answer')
}

// 3. 읽지 않는 주소 (요청 없음)
assert.equal((await ask('http://127.0.0.1/admin 요약해 줘')).problem.code, 'BLOCKED')
assert.equal((await ask('https://blog.naver.com/abc/1 요약해 줘')).problem.code, 'NOT_ALLOWED')
await shoot(app, page, 'url-problem')

// 4. 파일을 붙인 대화: 검색어 확인
await button('새 대화').click()
await button('웹 검색 끔').waitFor()
const memo = path.join(data, '견적 메모.txt')
writeFileSync(memo, '사무실 이전 견적 메모. 내부 암호명 "파란고래". 포장이사 견적은 180만원이다.')
await app.evaluate(({ dialog }, f) => (dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] })), memo)
await button('파일 붙이기').click()
await page.getByText('전체를 읽었습니다').waitFor({ timeout: 60000 })
await button('웹 검색 끔').click()
await send('이 견적이 시세에 비해 비싼 편이야?')
const dialog = page.getByRole('dialog', { name: '검색어 확인' })
await dialog.waitFor({ timeout: 120000 })
const query = await page.getByRole('textbox', { name: '검색어' }).inputValue()
console.log(`만든 검색어: ${query}`)
assert.ok(!query.includes('파란고래'))
await shoot(app, page, 'query-confirm')
await page.keyboard.press('Escape')
await dialog.waitFor({ state: 'hidden' })
await page.waitForTimeout(300)
assert.equal(await input.inputValue(), '이 견적이 시세에 비해 비싼 편이야?', '취소하면 질문이 입력창에 남는다')
assert.equal((await history()).length, 1, '취소하면 대화가 생기지 않는다')
await input.fill('')
await button('빼기').click()

// 5. 위키백과와 Exa 각 1회 (W9)
for (const [radio, name, question] of [
  [/위키백과/, 'wikipedia', '누리호가 뭐야?'],
  [/Exa/, 'exa', '누리호 5차 발사 결과 알려 줘'],
]) {
  await button('새 대화').click()
  await button('모델·정보').click()
  await button('검색 설정').click()
  await page.locator('label', { hasText: radio }).click()
  if (name === 'exa') await button('알고 Exa 쓰기').click()
  await button('저장').click()
  await button('웹 검색 끔').click()
  assert.equal((await ask(question)).status, 'done')
  await page.waitForTimeout(500)
  await shoot(app, page, `search-${name}`)
}

// 6. 저장 파일과 진단 정보에 검색어·주소가 새지 않는다.
const diagnostics = await page.evaluate(() => window.app.copyDiagnostics())
for (const word of ['최저임금', 'wikipedia', '누리호', '견적']) assert.ok(!diagnostics.includes(word), `진단 정보에 ${word}`)
assert.ok(!readFileSync(path.join(data, 'history.json'), 'utf8').includes('파란고래'))

await app.close()
report(path.join(shots, 'audit-web.json'))
