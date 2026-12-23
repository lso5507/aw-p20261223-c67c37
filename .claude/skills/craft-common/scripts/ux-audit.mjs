#!/usr/bin/env node
// 화면 마감 자동 검사. 사람이 놓치기 쉬운 결함을 숫자로 잡는다.
//
// CLI:  node .claude/skills/craft-common/scripts/ux-audit.mjs <url> [--out docs/craft/audit] [--cta "다시 하기"]...
//   데스크톱(1440x900)·모바일(390x844)에서 페이지를 열어 검사하고 <out>/audit.json 과 스크린샷을 남긴다.
// 모듈: import { audit } from "<이 파일 절대 경로>"; const r = await audit(page, { cta: ["한 판 더"] });
//   플레이 스크립트가 결과 화면 같은 "도달해야 보이는 화면"에서 직접 호출한다.
//
// playwright는 app/node_modules에서 찾는다 (작업 공간 루트에는 node_modules가 없다).

import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const BAD_TEXT = [/-0(\.0+)?(?![\d.])/, /\bNaN\b/, /\bundefined\b/, /\bnull\b/, /\[object Object\]/, /Invalid Date/, /lorem ipsum/i];

/** 현재 페이지 상태를 검사한다. page는 Playwright Page. */
export async function audit(page, opts = {}) {
  const cta = opts.cta ?? [];
  return page.evaluate(
    ({ cta, badText }) => {
      const vw = innerWidth;
      const vh = innerHeight;
      const visible = (el) => {
        const s = getComputedStyle(el);
        if (s.visibility === "hidden" || s.display === "none" || Number(s.opacity) === 0) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      };
      const label = (el) => {
        const t = (el.innerText || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40);
        return `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}「${t}」`;
      };

      // 1. 직접 텍스트를 가진 요소끼리 겹침 (조상·자손 관계 제외)
      const textEls = [...document.querySelectorAll("body *")].filter(
        (el) => visible(el) && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()),
      );
      const overlaps = [];
      for (let i = 0; i < textEls.length && overlaps.length < 30; i++) {
        for (let j = i + 1; j < textEls.length; j++) {
          const a = textEls[i], b = textEls[j];
          if (a.contains(b) || b.contains(a)) continue;
          const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (w > 4 && h > 4) overlaps.push({ a: label(a), b: label(b), px: Math.round(w * h) });
        }
      }

      // 2. 한국어 단어 중간 줄바꿈 (글자 단위로 줄 위치가 바뀌는 곳)
      const midWordBreaks = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walker.nextNode(), seen = 0; n && seen < 400 && midWordBreaks.length < 20; n = walker.nextNode()) {
        const t = n.textContent;
        if (!/[가-힣]{2}/.test(t) || !n.parentElement || !visible(n.parentElement)) continue;
        seen++;
        let prevTop = null;
        for (let i = 0; i < t.length; i++) {
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const r = range.getClientRects()[0];
          if (!r) continue;
          if (prevTop !== null && r.top > prevTop + 2 && /[가-힣]/.test(t[i]) && /[가-힣]/.test(t[i - 1] ?? "")) {
            midWordBreaks.push({ text: t.trim().slice(0, 40), at: t.slice(Math.max(0, i - 3), i) + "|" + t.slice(i, i + 3) });
            break;
          }
          prevTop = r.top;
        }
      }

      // 3. 가로 넘침, 화면 밖으로 잘린 요소
      const horizontalOverflow = document.documentElement.scrollWidth > vw + 1;
      const clipped = [...document.querySelectorAll("button, a, img, canvas, svg, input, [role=button]")]
        .filter(visible)
        .filter((el) => {
          const r = el.getBoundingClientRect();
          return r.left < -2 || r.right > vw + 2;
        })
        .slice(0, 15)
        .map(label);

      // 4. 작은 터치 대상 (모바일 폭에서만 의미)
      const smallTargets =
        vw <= 480
          ? [...document.querySelectorAll("button, a, [role=button], input[type=button]")]
              .filter(visible)
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width < 40 || r.height < 40;
              })
              .slice(0, 15)
              .map(label)
          : [];

      // 5. 화면에 보이는 이상한 문구
      const bodyText = document.body.innerText;
      const badTextHits = badText.map((s) => new RegExp(s.src, s.flags)).flatMap((re) => {
        const m = bodyText.match(re);
        return m ? [`${re}: …${bodyText.slice(Math.max(0, m.index - 15), m.index + 20).replace(/\s+/g, " ")}…`] : [];
      });

      // 6. 핵심 버튼이 스크롤 없이 보이는지
      const ctaAboveFold = cta.map((txt) => {
        const el = [...document.querySelectorAll("button, a, [role=button]")].find(
          (e) => visible(e) && e.innerText.includes(txt),
        );
        if (!el) return { cta: txt, found: false, aboveFold: false };
        const r = el.getBoundingClientRect();
        return { cta: txt, found: true, aboveFold: r.bottom <= vh && r.top >= 0 };
      });

      return {
        viewport: `${vw}x${vh}`,
        pageHeight: document.documentElement.scrollHeight,
        overlaps,
        midWordBreaks,
        horizontalOverflow,
        clipped,
        smallTargets,
        badTextHits,
        ctaAboveFold,
      };
    },
    { cta, badText: BAD_TEXT.map((r) => ({ src: r.source, flags: r.flags })) },
  );
}

async function loadPlaywright() {
  for (const base of [path.join(process.cwd(), "app", "package.json"), path.join(process.cwd(), "package.json")]) {
    try {
      return createRequire(base)("playwright");
    } catch {}
  }
  throw new Error("playwright를 찾을 수 없다. app/ 에서 `npm i -D playwright` 후 다시 실행하라.");
}

async function main() {
  const args = process.argv.slice(2);
  const url = args.find((a) => /^https?:\/\//.test(a));
  if (!url) {
    console.error("사용법: ux-audit.mjs <url> [--out <dir>] [--cta <문구>]...");
    process.exit(2);
  }
  const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : "docs/craft/audit";
  const cta = args.flatMap((a, i) => (a === "--cta" ? [args[i + 1]] : []));
  mkdirSync(out, { recursive: true });

  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch();
  const report = { url, checkedAt: new Date().toISOString(), runs: [] };
  for (const [name, viewport, mobile] of [
    ["desktop", { width: 1440, height: 900 }, false],
    ["mobile", { width: 390, height: 844 }, true],
  ]) {
    const ctx = await browser.newContext({ viewport, isMobile: mobile, hasTouch: mobile });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const bigResources = [];
    page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text().slice(0, 200)));
    page.on("pageerror", (e) => consoleErrors.push(`pageerror: ${e.message.slice(0, 200)}`));
    page.on("requestfailed", (r) => consoleErrors.push(`requestfailed: ${r.url().slice(0, 120)}`));
    page.on("response", async (r) => {
      const len = Number(r.headers()["content-length"] ?? 0);
      if (len > 1_000_000) bigResources.push({ url: r.url().slice(0, 120), mb: +(len / 1e6).toFixed(2) });
    });
    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(800);
    const shot = path.join(out, `${name}.png`);
    await page.screenshot({ path: shot, fullPage: true });
    report.runs.push({ name, screenshot: shot, consoleErrors, bigResources, ...(await audit(page, { cta })) });
    await ctx.close();
  }
  await browser.close();
  writeFileSync(path.join(out, "audit.json"), JSON.stringify(report, null, 2));

  for (const r of report.runs) {
    const issues = [
      r.overlaps.length && `텍스트 겹침 ${r.overlaps.length}`,
      r.midWordBreaks.length && `단어 중간 줄바꿈 ${r.midWordBreaks.length}`,
      r.horizontalOverflow && "가로 넘침",
      r.clipped.length && `화면 밖 요소 ${r.clipped.length}`,
      r.smallTargets.length && `작은 터치 대상 ${r.smallTargets.length}`,
      r.badTextHits.length && `이상한 문구 ${r.badTextHits.length}`,
      r.ctaAboveFold.some((c) => !c.found) && `핵심 버튼 못 찾음(${r.ctaAboveFold.filter((c) => !c.found).map((c) => c.cta).join(", ")})`,
      r.ctaAboveFold.some((c) => c.found && !c.aboveFold) && "핵심 버튼이 첫 화면 밖",
      r.consoleErrors.length && `콘솔 오류 ${r.consoleErrors.length}`,
      r.bigResources.length && `1MB 초과 리소스 ${r.bigResources.length}`,
    ].filter(Boolean);
    console.log(`${r.name}: ${issues.length ? issues.join(", ") : "이상 없음"}`);
  }
  console.log(`상세: ${path.join(out, "audit.json")}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
