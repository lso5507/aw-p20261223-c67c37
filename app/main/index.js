import { app, BrowserWindow, clipboard, ipcMain, net, session, shell } from 'electron'
import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { findModel } from '../shared/catalog.js'
import { toGB } from '../shared/fit.js'
import { Controller } from './controller.js'
import { buildDiagnostics, filterLog } from './diag.js'
import { LlamaServer } from './llama.js'
import { LLAMA_TAG } from './llama-version.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const exe = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server'
const llamaPath =
  (!app.isPackaged && process.env.LLAMA_SERVER_PATH) ||
  (app.isPackaged
    ? path.join(process.resourcesPath, 'llama', exe)
    : path.join(root, 'vendor', 'llama', `${process.platform}-${process.arch}`, exe))
const smokeFile = process.env.MALDONGMU_SMOKE

if (process.env.MALDONGMU_DATA) app.setPath('userData', process.env.MALDONGMU_DATA)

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

async function diagnostics() {
  const engine = controller.engine
  const text = buildDiagnostics({
    appVersion: app.getVersion(),
    llamaTag: LLAMA_TAG,
    os: `${os.type()} ${os.release()} (${process.arch})`,
    cpu: `${os.cpus()[0]?.model ?? '알 수 없음'} x${os.cpus().length}`,
    memoryGB: controller.memoryGB,
    freeGB: toGB(os.freemem()),
    model: findModel(engine.key)?.name ?? '선택 안 함',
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

/** CI용: 패키지한 앱이 화면까지 뜨는지와 llama-server가 들어 있는지를 파일에 남기고 끝낸다. */
function smoke() {
  window.webContents.once('did-finish-load', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1500))
    const heading = await window.webContents.executeJavaScript("document.querySelector('h1')?.textContent ?? ''")
    await writeFile(smokeFile, JSON.stringify({ heading, llama: existsSync(llamaPath), devices: await llama.listDevices() }))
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
      // 시스템 프록시를 따르도록 Electron의 net을 쓴다. 외부 접속은 모델 내려받기뿐이다.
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
    ipcMain.handle('send', (_e, id, messages) => void controller.send(id, messages))
    ipcMain.handle('stop', () => controller.stopChat())
    ipcMain.handle('diagnostics', diagnostics)
    ipcMain.handle('open-data', () => shell.openPath(app.getPath('userData')))
    await ready
    createWindow()
    if (smokeFile) smoke()
  })
  app.on('window-all-closed', () => app.quit())
  // llama-server가 끝난 것을 확인하고 종료한다(SIGTERM, 4초 뒤 SIGKILL).
  let stopping = false
  app.on('will-quit', (event) => {
    if (stopping || !llama.child) return
    event.preventDefault()
    stopping = true
    controller?.stopChat()
    llama.stop().finally(() => app.quit())
  })
  process.on('exit', () => llama.killNow())
}
