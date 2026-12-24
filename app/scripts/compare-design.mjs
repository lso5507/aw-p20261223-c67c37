// 시안 스크린샷과 구현의 픽셀 비교 (인수 조건 U1). 1280x1024, 2배율, 화면당 다른 픽셀 2% 이하면 통과.
// 비교 기준은 docs/design/screens.md "v4 시안" 표의 파일이다. 이름이 다른 것은 TARGETS에 적는다.
// 사용: node scripts/compare-design.mjs --states [상태…]  → 시안 없는 상태를 docs/craft/shots/v4-state-*.png 로
//       node scripts/compare-design.mjs [이름…]  → docs/design/diff/<이름>-app.png, <이름>-diff.png, result.json
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { build } from 'vite'
import { audit } from '../../.claude/skills/craft-common/scripts/ux-audit.mjs'
import { hideScrolledOut } from './app-driver.mjs'

/** 화면 이름(design.html?screen=)과 비교 기준 시안 */
const TARGETS = {
  download: 'download-v4',
  'add-model': 'add-model-v4',
  'chat-empty': 'chat-empty-v3',
  'chat-v4': 'chat-v4',
  'chat-blocked-v4': 'chat-blocked-v4',
  'search-settings-v4': 'search-settings-v4',
  'search-settings-exa-v4': 'search-settings-exa-v4',
  'query-confirm-v4': 'query-confirm-v4',
  results: 'results-v4',
}
/** 시안이 없는 상태(--states). 세 창 크기로 캡처하고 화면 자동 검사를 한다. 픽셀 비교는 하지 않는다. */
const STATES = ['tavily-key', 'tavily-saved', 'tavily-memory', 'preparing', 'searching', 'pages', 'generate', 'blocked', 'limit', 'url-read', 'file-reading', 'file-long', 'file-whole', 'file-error', 'needs-file', 'urls']
const states = process.argv[2] === '--states'
const args = process.argv.slice(states ? 3 : 2)
const names = states ? [] : args.length ? args : Object.keys(TARGETS)
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const design = path.join(root, '..', 'docs', 'design')
const out = path.join(design, 'diff')
const dist = await mkdtemp(path.join(os.tmpdir(), 'design-'))
await build({
  configFile: path.join(root, 'vite.config.mjs'),
  root: path.join(root, 'renderer'),
  logLevel: 'error',
  build: { outDir: dist, emptyOutDir: true, rollupOptions: { input: path.join(root, 'renderer', 'design.html') } },
})

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff' }
const server = createServer(async (req, res) => {
  try {
    const file = path.join(dist, path.normalize(new URL(req.url, 'http://x').pathname))
    const body = await readFile(file)
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' }).end(body)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

await mkdir(out, { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1280, height: 1024 }, deviceScaleFactor: 2 })
const errors = []
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', (e) => errors.push(e.message))
if (states) {
  const shots = path.join(root, '..', 'docs', 'craft', 'shots')
  const runs = []
  for (const name of args.length ? args : STATES) {
    for (const [width, height] of [[720, 560], [1280, 1024], [1440, 900]]) {
      await page.setViewportSize({ width, height })
      await page.goto(`http://127.0.0.1:${server.address().port}/design.html?screen=state-${name}`, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      await page.screenshot({ path: path.join(shots, `v4-state-${name}-${width}.png`), scale: 'css', animations: 'disabled' })
      await hideScrolledOut(page, true)
      const r = await audit(page)
      await hideScrolledOut(page, false)
      const modal = await page.locator('[aria-modal="true"]').count()
      const found = {
        ...(!modal && r.overlaps.length && { overlaps: r.overlaps }),
        ...(r.midWordBreaks.length && { midWordBreaks: r.midWordBreaks }),
        ...(r.horizontalOverflow && { horizontalOverflow: true }),
        ...(r.badTextHits.length && { badText: r.badTextHits }),
      }
      runs.push({ screen: name, viewport: r.viewport, ...found })
      if (Object.keys(found).length) console.log(name, width, JSON.stringify(found).slice(0, 400))
    }
  }
  await writeFile(path.join(root, '..', 'docs', 'craft', 'audit', 'v4-states.json'), `${JSON.stringify({ consoleErrors: errors, runs }, null, 2)}\n`)
  console.log(`캡처·검사 ${runs.length}화면, 지적 ${runs.filter((r) => Object.keys(r).length > 2).length}, 콘솔 오류`, errors)
  await browser.close()
  server.close()
  await rm(dist, { recursive: true, force: true })
  process.exit(0)
}
// 일부만 비교하면 나머지 수치는 남겨 둔다.
const previous = args.length ? JSON.parse(await readFile(path.join(out, 'result.json'), 'utf8')).differentPixelPercent : {}
const result = {}
for (const name of names) {
  await page.goto(`http://127.0.0.1:${server.address().port}/design.html?screen=${name}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const shot = await page.screenshot({ animations: 'disabled' })
  await writeFile(path.join(out, `${name}-app.png`), shot)
  const a = PNG.sync.read(await readFile(path.join(design, 'screens', `${TARGETS[name]}.png`)))
  const b = PNG.sync.read(shot)
  const diff = new PNG({ width: a.width, height: a.height })
  const count = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 })
  await writeFile(path.join(out, `${name}-diff.png`), PNG.sync.write(diff))
  result[name] = Number(((count / (a.width * a.height)) * 100).toFixed(3))
  console.log(name, `${result[name]}%`, result[name] <= 2 ? '통과' : '초과')
}
await writeFile(path.join(out, 'result.json'), `${JSON.stringify({ baseline: TARGETS, differentPixelPercent: { ...previous, ...result }, limit: 2, errors }, null, 2)}\n`)
console.log('콘솔 오류', errors)
await browser.close()
server.close()
await rm(dist, { recursive: true, force: true })
process.exit(Object.values(result).some((v) => v > 2) ? 1 : 0)
