import { app, BrowserWindow, clipboard, dialog, ipcMain, net, safeStorage, session, shell, utilityProcess } from 'electron'
import { existsSync } from 'node:fs'
import { readdir, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { toGB } from '../shared/fit.js'
import { Controller } from './controller.js'
import { buildDiagnostics, filterLog } from './diag.js'
import { LlamaServer } from './llama.js'
import { LLAMA_TAG } from './llama-version.js'
import { EXTENSIONS } from './tools/extract.js'
import { processExtractor } from './tools/file.js'
import { blocked, extractPage } from './tools/web/extract.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
const llamaPath =
  (!app.isPackaged && process.env.LLAMA_SERVER_PATH) ||
  (app.isPackaged
    ? path.join(process.resourcesPath, 'llama', exe)
    : path.join(root, 'vendor', 'llama', `${process.platform}-${process.arch}`, exe))
const smokeFile = process.env.MALDONGMU_SMOKE

if (process.env.MALDONGMU_DATA) app.setPath('userData', process.env.MALDONGMU_DATA)

// 맞춤법 검사기는 앱을 켜기만 해도 Google에서 사전을 받는다(Windows·Linux). 창의 spellcheck: false로는 막히지 않아
// 만들어지는 모든 세션의 검사 언어를 비운다. macOS는 OS 검사기를 써서 받는 것이 없다.
const sessions = []
app.on('session-created', (created) => {
  sessions.push(created)
  if (process.platform !== 'darwin') created.setSpellCheckerLanguages([])
})

let window = null
let controller = null
const llama = new LlamaServer({ binPath: llamaPath })

function createWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 720,
    minHeight: 560,
    useContentSize: true,
    title: '말동무',
    backgroundColor: '#F7FAF8',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(root, 'main', 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  window.webContents.on('will-navigate', (event) => event.preventDefault())
  window.loadFile(path.join(root, 'dist', 'renderer', 'index.html'))
  window.on('closed', () => (window = null))
}

const extract = processExtractor(() =>
  utilityProcess.fork(path.join(root, 'main', 'tools', 'extract-worker.js'), [], {
    env: { ...process.env, KORDOC_OFFLINE: '1', KORDOC_NO_HANCOM: '1' },
    serviceName: 'maldongmu-file',
    stdio: 'ignore',
  }),
)

async function pickFile(conversationId) {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    title: '파일 붙이기',
    properties: ['openFile'],
    filters: [{ name: '문서와 글 파일', extensions: EXTENSIONS }],
  })
  if (!canceled && filePaths[0]) await controller.attach(conversationId, filePaths[0])
}

/** CI용: 패키지한 앱에서 폴더의 파일을 실제 추출 프로세스로 읽고, 빼기로 한 OCR 패키지가 남았는지 본다. */
async function smokeFiles(dir) {
  const files = {}
  for (const name of await readdir(dir)) {
    const result = await extract(path.join(dir, name))
    files[name] = result.error ?? result.text.slice(0, 200)
  }
  const excluded = ['onnxruntime-node', 'onnxruntime-common', 'sharp', '@img', 'zxing-wasm', '@hyzyla', '@huggingface']
  return { files, excludedPresent: excluded.filter((name) => existsSync(path.join(root, 'node_modules', name))) }
}

async function diagnostics() {
  const engine = controller.engine
  const text = buildDiagnostics({
    appVersion: app.getVersion(),
    llamaTag: LLAMA_TAG,
    os: `${os.type()} ${os.release()} (${process.arch})`,
    cpu: `${os.cpus()[0]?.model ?? '알 수 없음'} x${os.cpus().length}`,
    memoryGB: controller.memoryGB,
    freeGB: toGB(os.freemem()),
    model: controller.find(engine.key)?.name ?? '선택 안 함',
    useGpu: controller.settings.useGpu,
    device: engine.device ?? (engine.status === 'error' ? '열기 실패' : '-'),
    loadSeconds: engine.loadMs ? `${(engine.loadMs / 1000).toFixed(1)}초` : '-',
    speeds: controller.speeds,
    devices: await llama.listDevices(),
    lastError: controller.lastError && filterLog([controller.lastError], os.homedir())[0],
    log: filterLog(llama.log, os.homedir()),
  })
  clipboard.writeText(text)
  return text
}

async function importFile(replaceKey) {
  const { canceled, filePaths } = await dialog.showOpenDialog(window, {
    title: '모델 파일 불러오기',
    properties: ['openFile'],
    filters: [{ name: 'GGUF 모델', extensions: ['gguf'] }],
  })
  if (canceled || !filePaths[0]) return null
  return controller.importFile(filePaths[0], replaceKey)
}

/** @returns 저장한 파일 이름. 취소하면 null */
async function saveResults() {
  const today = new Date().toLocaleDateString('sv-SE')
  const { canceled, filePath } = await dialog.showSaveDialog(window, {
    title: '결과 저장',
    defaultPath: path.join(app.getPath('documents'), `말동무-결과-${today}.md`),
    filters: [{ name: '글 파일', extensions: ['md', 'txt'] }],
  })
  if (canceled || !filePath) return null
  try {
    // 앞에 BOM을 둬 어느 편집기에서 열어도 한글이 깨지지 않게 한다.
    await writeFile(filePath, `\uFEFF${controller.exportText()}`, 'utf8')
  } catch (error) {
    return { error: error.message }
  }
  return { name: path.basename(filePath) }
}

const SMOKE_PAGE = `<html><head><title>본문 추출 확인</title><link rel="stylesheet" href="https://example.com/a.css"></head><body><nav>메뉴</nav><article><h1>본문 추출 확인</h1>${'<p>말동무 본문 추출 확인 문단입니다. 저장한 페이지에서 글만 뽑고 다른 것은 불러오지 않습니다.</p>'.repeat(8)}<img src="https://example.com/a.png"><script src="https://example.com/a.js"></script><iframe src="https://example.com/"></iframe></article></body></html>`

/** CI용: 패키지한 앱이 화면까지 뜨는지와 llama-server가 들어 있는지를 파일에 남기고 끝낸다. */
function smoke() {
  window.webContents.once('did-finish-load', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const heading = await window.webContents.executeJavaScript("document.querySelector('h1')?.textContent ?? ''")
    const extraction = process.env.MALDONGMU_SMOKE_FILES && (await smokeFiles(process.env.MALDONGMU_SMOKE_FILES))
    // 패키지 안에서 본문 추출이 되고, 원격 자원을 부르지 않는지 본다.
    const page = await extractPage(SMOKE_PAGE).catch((error) => ({ error: error.message }))
    // 사전 받기는 뒤에서 일어나므로 조금 기다린 뒤 본다.
    await new Promise((resolve) => setTimeout(resolve, 5000))
    const spellcheck = {
      sessions: sessions.length,
      languages: process.platform === 'darwin' ? [] : sessions.flatMap((s) => s.getSpellCheckerLanguages()),
      dictionaries: await readdir(path.join(app.getPath('userData'), 'Dictionaries')).catch(() => []),
    }
    await writeFile(smokeFile, JSON.stringify({ heading, llama: existsSync(llamaPath), devices: await llama.listDevices(), ...extraction, page, pageRequests: blocked.count, spellcheck }))
    app.quit()
  })
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  app.whenReady().then(async () => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, done) => done(false))
    controller = new Controller({
      dataDir: app.getPath('userData'),
      memoryGB: toGB(os.totalmem()),
      llama,
      extract,
      extractPage,
      safeStorage,
      // 모델 내려받기는 시스템 프록시를 따르도록 Electron의 net을 쓴다. 그 밖의 외부 접속은 이용자가 켠 검색과
      // 붙여 넣은 주소의 페이지 읽기뿐이며, 접속하는 순간의 주소를 검사해야 해서 tools/web/fetch.js(Node)를 지난다.
      downloadFetch: (url, init) => net.fetch(url, init),
      emitState: (state) => window?.webContents.send('state', state),
      emitChat: (event) => window?.webContents.send('chat', event),
    })
    const ready = controller.init()
    ipcMain.handle('state', async () => (await ready, controller.state()))
    ipcMain.handle('download', (_e, key) => controller.startDownload(key))
    ipcMain.handle('pause', () => controller.pauseDownload())
    ipcMain.handle('cancel', () => controller.cancelDownload())
    ipcMain.handle('open', (_e, key, options) => void controller.open(key, options))
    ipcMain.handle('gpu', (_e, useGpu) => void controller.setGpu(Boolean(useGpu)))
    ipcMain.handle('send', (_e, conversationId, text, options) => controller.send(conversationId, text, { web: options?.web !== false }))
    ipcMain.handle('retry', (_e, conversationId, options) => controller.retry(conversationId, { web: options?.web !== false }))
    ipcMain.handle('set-search', (_e, conversationId, on) => controller.setSearch(conversationId, Boolean(on)))
    ipcMain.handle('search-config', (_e, config) => controller.configureSearch(config))
    ipcMain.handle('search-key', (_e, key) => controller.setSearchKey(key))
    ipcMain.handle('search-key-remove', () => controller.removeSearchKey())
    ipcMain.handle('confirm-query', (_e, answer) => controller.confirmQuery(answer))
    ipcMain.handle('open-source', (_e, conversationId, messageId, index) => {
      const url = controller.sourceUrl(conversationId, messageId, index)
      if (url) return shell.openExternal(url)
    })
    ipcMain.handle('grade', (_e, conversationId, messageId, grade) => controller.grade(conversationId, messageId, grade))
    ipcMain.handle('history', async () => (await ready, controller.history.conversations))
    ipcMain.handle('rescan', () => controller.rescan())
    ipcMain.handle('remove', (_e, key) => controller.remove(key))
    ipcMain.handle('find-files', (_e, repo) => controller.findFiles(repo))
    ipcMain.handle('add-model', (_e, name) => controller.addFromRepo(name))
    ipcMain.handle('import-file', (_e, replaceKey) => importFile(replaceKey))
    ipcMain.handle('save-results', saveResults)
    ipcMain.handle('stop', () => controller.stopChat())
    ipcMain.handle('diagnostics', diagnostics)
    ipcMain.handle('pick-file', (_e, conversationId) => pickFile(conversationId))
    ipcMain.handle('attach-path', (_e, conversationId, filePath) => controller.attach(conversationId, String(filePath)))
    ipcMain.handle('cancel-attach', (_e, conversationId) => controller.cancelAttach(conversationId))
    ipcMain.handle('detach', (_e, conversationId) => controller.detach(conversationId))
    ipcMain.handle('section', (_e, conversationId, section) => controller.setSection(conversationId, section))
    ipcMain.handle('open-data', () => shell.openPath(app.getPath('userData')))
    try {
      await ready
    } catch (error) {
      // 읽지 못한 파일을 덮어쓰지 않도록 화면을 열지 않고, 이유를 알린 뒤 끝낸다.
      dialog.showErrorBox(
        '말동무를 시작하지 못했습니다',
        `저장된 파일을 읽지 못했습니다. 아래 파일을 다른 프로그램이 잠그고 있지 않은지, 읽기 권한이 있는지 확인한 뒤 다시 실행해 주세요.\n\n${error.path ?? app.getPath('userData')}\n(${error.code ?? error.message})`,
      )
      app.exit(1)
      return
    }
    createWindow()
    if (smokeFile) smoke()
  })
  app.on('window-all-closed', () => app.quit())
  // llama-server가 끝난 것을 확인하고(SIGTERM, 4초 뒤 SIGKILL) 남은 저장을 마친 뒤 종료한다.
  // 끝낼 것이 없으면 will-quit이 처리되는 중에 다시 부른 quit()이 무시되어 창 없이 남으므로, 다음 차례에 부른다.
  let stopping = false
  app.on('will-quit', (event) => {
    if (stopping || !controller) return
    event.preventDefault()
    stopping = true
    controller.stopChat()
    Promise.allSettled([llama.stop(), controller.flush()]).finally(() => setImmediate(() => app.quit()))
  })
  process.on('exit', () => llama.killNow())
}
