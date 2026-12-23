// 시안 스크린샷과 구현의 픽셀 비교 (인수 조건 U1). 1280x1024, 2배율, 화면당 다른 픽셀 2% 이하면 통과.
// 사용: node scripts/compare-design.mjs  → docs/design/diff/<이름>-app.png, <이름>-diff.png, result.json
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pixelmatch from 'pixelmatch'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import { build } from 'vite'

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
const result = {}
for (const name of ['download', 'add-model', 'chat', 'chat-empty', 'results']) {
  await page.goto(`http://127.0.0.1:${server.address().port}/design.html?screen=${name}`, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  const shot = await page.screenshot({ animations: 'disabled' })
  await writeFile(path.join(out, `${name}-app.png`), shot)
  const a = PNG.sync.read(await readFile(path.join(design, 'screens', `${name}.png`)))
  const b = PNG.sync.read(shot)
  const diff = new PNG({ width: a.width, height: a.height })
  const count = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold: 0.1 })
  await writeFile(path.join(out, `${name}-diff.png`), PNG.sync.write(diff))
  result[name] = Number(((count / (a.width * a.height)) * 100).toFixed(3))
  console.log(name, `${result[name]}%`, result[name] <= 2 ? '통과' : '초과')
}
await writeFile(path.join(out, 'result.json'), `${JSON.stringify({ differentPixelPercent: result, limit: 2, errors }, null, 2)}\n`)
console.log('콘솔 오류', errors)
await browser.close()
server.close()
await rm(dist, { recursive: true, force: true })
process.exit(Object.values(result).some((v) => v > 2) ? 1 : 0)
