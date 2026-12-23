// e2e.mjs와 states.mjs가 같이 쓰는 앱 실행·창 크기·캡처·화면 자동 검사.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron } from 'playwright-core'
import { audit } from '../../.claude/skills/craft-common/scripts/ux-audit.mjs'

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
export const electronPath = path.join(root, 'node_modules', 'electron', 'dist', 'electron')
// 앱의 최소 창(720x560)부터. 데스크톱 앱이라 390px 폭은 없다.
const SIZES = [[1280, 1024], [1440, 900], [720, 560]]

export function driver(dataDir, shotsDir) {
  mkdirSync(shotsDir, { recursive: true })
  const errors = []
  const audits = []

  async function launch() {
    const app = await _electron.launch({ executablePath: electronPath, args: [root, '--no-sandbox'], env: { ...process.env, MALDONGMU_DATA: dataDir } })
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

  // ux-audit은 스크롤 영역에 잘려 보이지 않는 글자도 겹침으로 세므로, 검사하는 동안만 감춘다.
  const hideScrolledOut = (page, hide) =>
    page.evaluate((hide) => {
      for (const el of document.querySelectorAll('[data-audit-hidden]')) {
        el.style.visibility = ''
        el.removeAttribute('data-audit-hidden')
      }
      if (!hide) return
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect()
        for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
          if (!/auto|scroll/.test(getComputedStyle(box).overflowY)) continue
          const b = box.getBoundingClientRect()
          if (r.top >= b.top - 1 && r.bottom <= b.bottom + 1) continue
          // 큰 묶음은 두고 안의 글자 줄만 감춘다.
          if (r.height > b.height / 2) continue
          el.style.visibility = 'hidden'
          el.setAttribute('data-audit-hidden', '')
          break
        }
      }
    }, hide)

  async function shoot(app, page, name) {
    for (const [w, h] of SIZES) {
      await size(app, page, w, h)
      await page.screenshot({ path: path.join(shotsDir, `${name}-${w}.png`) })
      const overflow = await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight])
      assert.ok(overflow.every((px) => px <= 0), `${name} ${w}: 창 전체 넘침 ${overflow}px`)
      await hideScrolledOut(page, true)
      const r = await audit(page)
      await hideScrolledOut(page, false)
      // 대화상자·패널이 덮은 뒤 화면의 글자와는 겹치는 것이 정상이다.
      const modal = await page.locator('[aria-modal="true"]').count()
      const found = {
        ...(!modal && r.overlaps.length && { overlaps: r.overlaps }),
        ...(r.midWordBreaks.length && { midWordBreaks: r.midWordBreaks }),
        ...(r.horizontalOverflow && { horizontalOverflow: true }),
        ...(r.clipped.length && { clipped: r.clipped }),
        ...(r.badTextHits.length && { badText: r.badTextHits }),
      }
      audits.push({ screen: name, viewport: r.viewport, ...found })
    }
    await size(app, page, 1280, 860)
  }

  /** 검사 결과를 파일에 남기고 문제가 있는 화면을 출력한다. */
  function report(file) {
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify({ consoleErrors: errors, runs: audits }, null, 2)}\n`)
    const bad = audits.filter((a) => Object.keys(a).length > 2)
    console.log(`ux-audit ${audits.length}화면 중 지적 ${bad.length}`, bad.map((a) => `${a.screen} ${a.viewport} ${JSON.stringify(a).slice(0, 300)}`).join('\n'))
    console.log('콘솔 오류:', errors.length ? errors : '없음')
  }

  return { launch, size, shoot, report }
}
