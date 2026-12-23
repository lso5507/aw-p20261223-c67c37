// 앱의 상태와 동작. Electron에 의존하지 않아 단위 검사할 수 있다.
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { CATALOG, findModel } from '../shared/catalog.js'
import { fitOf, recommendedKey } from '../shared/fit.js'
import { speedLine } from '../shared/format.js'
import { streamChat } from './chat.js'
import { DownloadError, downloadFile, sizeOf } from './download.js'
import { loadSettings, saveSettings } from './settings.js'

// 화면에는 값만 보낸다. Promise나 AbortController는 IPC로 복제할 수 없다.
const publicJob = ({ key, status, received, total, eta, error, shortfall }) => ({ key, status, received, total, eta, error, shortfall })

export class Controller {
  constructor({ dataDir, memoryGB, llama, downloadFetch = fetch, emitState, emitChat }) {
    this.dataDir = dataDir
    this.memoryGB = memoryGB
    this.llama = llama
    this.downloadFetch = downloadFetch
    this.emitState = emitState
    this.emitChat = emitChat
    this.settingsFile = path.join(dataDir, 'settings.json')
    this.download = null
    this.engine = { status: 'idle' }
    this.speeds = []
    this.lastError = null
    this.local = {}
    llama.onExit = (reason) => {
      this.lastError = `llama-server 종료 (${reason})`
      this.setEngine({ status: 'error', key: this.engine.key })
    }
  }

  async init() {
    this.settings = await loadSettings(this.settingsFile)
    await this.scan()
    const { selected } = this.settings
    if (selected && this.local[selected]?.installed) void this.open(selected)
  }

  modelPath(model) {
    return path.join(this.dataDir, 'models', model.key, model.file)
  }

  async scan() {
    for (const model of CATALOG) {
      const file = this.modelPath(model)
      this.local[model.key] = {
        installed: (await sizeOf(file)) === model.size,
        partial: await sizeOf(`${file}.part`),
      }
    }
  }

  state() {
    const recommended = recommendedKey(this.memoryGB)
    return {
      memoryGB: this.memoryGB,
      recommended,
      models: CATALOG.map(({ key, name, size, license, source, note, memRecommended, memMinimum }) => ({
        key, name, size, license, source, note, memRecommended, memMinimum,
        fit: fitOf(this.memoryGB, { memRecommended, memMinimum }),
        ...this.local[key],
      })),
      download: this.download && publicJob(this.download),
      engine: this.engine,
      useGpu: this.settings.useGpu,
      selected: this.settings.selected,
    }
  }

  push() {
    this.emitState(this.state())
  }

  setEngine(engine) {
    this.engine = engine
    this.push()
  }

  async save(patch) {
    Object.assign(this.settings, patch)
    await saveSettings(this.settingsFile, this.settings)
  }

  async startDownload(key) {
    const model = findModel(key)
    if (!model || ['downloading', 'verifying'].includes(this.download?.status)) return
    const abort = new AbortController()
    const job = { key, status: 'downloading', received: this.local[key].partial, total: model.size, eta: null, abort }
    this.download = job
    this.push()
    const samples = []
    let lastPush = 0
    job.done = downloadFile({
      url: model.url,
      dest: this.modelPath(model),
      size: model.size,
      sha256: model.sha256,
      signal: abort.signal,
      fetchImpl: this.downloadFetch,
      onProgress: ({ phase, received }) => {
        const now = Date.now()
        const changed = job.status !== phase
        job.status = phase
        job.received = received
        if (!changed && now - lastPush < 300) return
        lastPush = now
        // 최근 10초의 속도로 남은 시간을 셈한다.
        samples.push([now, received])
        while (samples.length > 2 && now - samples[0][0] > 10000) samples.shift()
        const [t0, r0] = samples[0]
        job.eta = now - t0 > 1500 && received > r0 ? ((model.size - received) / (received - r0)) * ((now - t0) / 1000) : null
        this.push()
      },
    })
      .then(async () => {
        this.download = null
        await this.scan()
        this.push()
      })
      .catch(async (error) => {
        await this.scan()
        if (error.code === 'ABORT') {
          if (job.cancelled) {
            await rm(`${this.modelPath(model)}.part`, { force: true })
            await this.scan()
            if (this.download === job) this.download = null
          } else {
            job.status = 'paused'
          }
        } else {
          job.status = 'error'
          job.error = error instanceof DownloadError ? error.code : 'NET'
          job.shortfall = error.shortfall
          job.received = this.local[key].partial
          this.lastError = `내려받기 실패 ${job.error} ${error.status ?? error.cause?.message ?? ''}`.trim()
        }
        this.push()
      })
  }

  pauseDownload() {
    this.download?.abort.abort()
  }

  async cancelDownload() {
    const job = this.download
    if (!job) return
    if (['downloading', 'verifying'].includes(job.status)) {
      job.cancelled = true
      job.abort.abort()
      return
    }
    await rm(`${this.modelPath(findModel(job.key))}.part`, { force: true })
    this.download = null
    await this.scan()
    this.push()
  }

  async open(key, { gpu = this.settings.useGpu } = {}) {
    const model = findModel(key)
    if (!model || !this.local[key]?.installed) return
    this.stopChat()
    await this.save({ selected: key })
    const ticket = Symbol()
    this.opening?.abort.abort()
    const abort = new AbortController()
    this.opening = { ticket, abort }
    this.setEngine({ status: 'loading', key, since: Date.now() })
    const attempt = (useGpu) =>
      this.llama.start({
        modelDir: path.dirname(this.modelPath(model)),
        modelFile: model.file,
        gpu: useGpu,
        signal: abort.signal,
      })
    try {
      let server
      let fellBack = false
      try {
        server = await attempt(gpu)
      } catch (error) {
        if (!gpu || abort.signal.aborted) throw error
        this.lastError = `GPU로 열기 실패: ${error.message}`
        fellBack = true
        server = await attempt(false)
      }
      if (this.opening?.ticket !== ticket) return
      this.server = server
      this.setEngine({ status: 'ready', key, device: server.device.label, gpu: server.device.gpu, fellBack, loadMs: server.loadMs })
    } catch (error) {
      if (this.opening?.ticket !== ticket) return
      this.lastError = error.message
      this.setEngine({ status: 'error', key })
    }
  }

  async setGpu(useGpu) {
    await this.save({ useGpu })
    this.push()
    if (this.engine.key) await this.open(this.engine.key)
  }

  /** messages: 지금 질문까지의 {role, content} 목록 */
  async send(id, messages) {
    if (this.engine.status !== 'ready' || this.chat) return this.emitChat({ id, type: 'error' })
    const abort = new AbortController()
    this.chat = abort
    try {
      const result = await streamChat({
        port: this.server.port,
        apiKey: this.server.apiKey,
        messages,
        signal: abort.signal,
        onDelta: (text) => this.emitChat({ id, type: 'delta', text }),
      })
      if (!result.stopped) {
        this.speeds = [...this.speeds, `${findModel(this.engine.key)?.name}: ${speedLine(result.firstMs, result.tps)}`].slice(-5)
      }
      this.emitChat({ id, type: 'done', ...result, text: undefined })
    } catch (error) {
      this.lastError = `생성 실패: ${error.message}`
      this.emitChat({ id, type: 'error' })
    } finally {
      if (this.chat === abort) this.chat = null
    }
  }

  stopChat() {
    this.chat?.abort()
    this.chat = null
  }
}
