// 본문 추출. 네트워크를 전부 막은 별도 세션의 샌드박스 숨은 창에서 DOMParser 결과에 Readability를 적용한다.
// DOMParser가 만든 문서는 스크립트를 실행하지 않고 그림·글꼴을 불러오지 않는다.
import { BrowserWindow, session } from 'electron'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const TIMEOUT_MS = 5000
const PARTITION = 'maldongmu-extract'

let library
const readability = () => (library ??= readFileSync(createRequire(import.meta.url).resolve('@mozilla/readability/Readability.js'), 'utf8'))

// 창 안에서 실행한다.
const run = (html) => {
  const parse = (source) => new DOMParser().parseFromString(source, 'text/html')
  const article = new Readability(parse(html)).parse()
  if (!article) return { title: '', text: '' }
  const body = parse(article.content).body
  // 문단 경계를 남긴다.
  for (const el of body.querySelectorAll('p,div,li,tr,br,h1,h2,h3,h4,h5,h6,blockquote,pre,section,article,table')) el.append('\n')
  for (const el of body.querySelectorAll('td,th')) el.append(' ')
  return { title: article.title ?? '', text: body.textContent }
}

/** 막은 요청의 수. 0이어야 정상이다(검사용). */
export const blocked = { count: 0 }

let prepared = false
function isolated() {
  const own = session.fromPartition(PARTITION)
  if (prepared) return own
  own.setPermissionRequestHandler((_wc, _permission, done) => done(false))
  own.webRequest.onBeforeRequest((_details, done) => {
    blocked.count++
    done({ cancel: true })
  })
  prepared = true
  return own
}

export async function extractPage(html, signal) {
  const window = new BrowserWindow({
    show: false,
    webPreferences: { session: isolated(), sandbox: true, contextIsolation: true, images: false, webSecurity: true, spellcheck: false },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  let timer
  let abort
  try {
    return await Promise.race([
      (async () => {
        await window.loadURL('about:blank')
        window.webContents.on('will-navigate', (event) => event.preventDefault())
        await window.webContents.executeJavaScript(`${readability()};0`)
        return window.webContents.executeJavaScript(`(${run})(${JSON.stringify(html)})`)
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('TIMEOUT')), TIMEOUT_MS)
        abort = () => reject(new Error('ABORT'))
        signal?.addEventListener('abort', abort)
      }),
    ])
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', abort)
    window.destroy()
  }
}
