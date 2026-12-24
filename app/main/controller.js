// 앱의 상태와 동작. Electron에 의존하지 않아 단위 검사할 수 있다.
import { randomUUID } from 'node:crypto'
import { rm } from 'node:fs/promises'
import path from 'node:path'
import { PROVIDERS } from '../shared/search.js'
import { findUrls, MAX_URLS } from '../shared/urls.js'
import { CATALOG, findModel } from '../shared/catalog.js'
import { fitOf, fitOfFile, recommendedKey } from '../shared/fit.js'
import { speedLine } from '../shared/format.js'
import { exportText } from '../shared/results.js'
import { streamChat, SYSTEM_PROMPT } from './chat.js'
import { DownloadError, downloadFile, sizeOf } from './download.js'
import { HfError, listGguf } from './hf.js'
import { contextFor, History } from './history.js'
import { fileModel, hfModel, ImportError, inspectGguf, Library } from './library.js'
import { Secrets } from './secrets.js'
import { loadSettings, saveSettings } from './settings.js'
import { flushWrites } from './store.js'
import { ANSWER_TOKENS, countText, fitHistory, PROMPT_LIMIT } from './tools/budget.js'
import { extractFile } from './tools/extract.js'
import { splitSections } from './tools/file.js'
import { prepareTools } from './tools/index.js'
import { createSearch } from './tools/search/index.js'
import { makeQuery } from './tools/search/query.js'
import { createNet } from './tools/web/fetch.js'
import { WebError } from './tools/web/guard.js'
import { pageReader } from './tools/web/pages.js'

// 화면에는 값만 보낸다. Promise나 AbortController는 IPC로 복제할 수 없다.
// 파일 글은 화면으로도 보내지 않는다.
const publicFile = ({ file, reading, error }) => ({
  reading: reading?.name,
  error,
  file: file && { name: file.name, section: file.section + 1, sections: file.sections.length, replaced: file.replaced },
})

// 질문을 뺀 자리가 이보다 작으면 웹 자료를 쓸 수 없어 요청을 만들기 전에 알린다.
const MIN_WEB_ROOM = 600

const publicJob = ({ key, status, received, total, eta, error, shortfall }) => ({ key, status, received, total, eta, error, shortfall })

export class Controller {
  constructor({ dataDir, memoryGB, llama, downloadFetch = fetch, emitState, emitChat, extract = extractFile, net = createNet(), extractPage, safeStorage, searchOptions }) {
    this.net = net
    this.search = createSearch(searchOptions)
    this.extractPage = extractPage
    this.secrets = new Secrets(path.join(dataDir, 'secrets.json'), safeStorage)
    // 웹 검색을 켠 대화. 새 대화는 ''. 저장하지 않으며 처음 값은 끔이다.
    this.searching = new Set()
    this.confirming = null
    this.preparingStage = null
    this.dataDir = dataDir
    this.memoryGB = memoryGB
    this.llama = llama
    this.downloadFetch = downloadFetch
    this.emitState = emitState
    this.emitChat = emitChat
    this.settingsFile = path.join(dataDir, 'settings.json')
    this.history = new History(path.join(dataDir, 'history.json'))
    this.library = new Library(path.join(dataDir, 'library.json'))
    this.listing = null
    this.answering = null
    this.download = null
    this.engine = { status: 'idle' }
    this.speeds = []
    this.lastError = null
    this.local = {}
    this.extract = extract
    // 대화별 첨부. 새 대화는 ''. 파일 글은 여기(메모리)에만 있다.
    this.files = new Map()
    llama.onExit = (reason) => {
      this.lastError = `llama-server 종료 (${reason})`
      this.setEngine({ status: 'error', key: this.engine.key, crashed: true })
    }
  }

  async init() {
    this.settings = await loadSettings(this.settingsFile)
    await this.history.load()
    await this.library.load()
    await this.secrets.load()
    await this.scan()
    const { selected } = this.settings
    if (selected && this.local[selected]?.installed) void this.open(selected)
  }

  find(key) {
    return findModel(key) ?? this.library.find(key)
  }

  modelPath(model) {
    return model.custom === 'file' ? model.path : path.join(this.dataDir, 'models', model.key, model.file)
  }

  async scan() {
    for (const model of [...CATALOG, ...this.library.models]) {
      const file = this.modelPath(model)
      const size = await sizeOf(file)
      // 불러온 파일은 사용자가 바꿀 수 있으므로 있기만 하면 쓴다.
      this.local[model.key] =
        model.custom === 'file'
          ? { installed: size > 0, partial: 0 }
          : { installed: size === model.size, partial: await sizeOf(`${file}.part`) }
    }
  }

  async rescan() {
    await this.scan()
    this.push()
  }

  state() {
    const recommended = recommendedKey(this.memoryGB)
    return {
      memoryGB: this.memoryGB,
      recommended,
      models: [...CATALOG, ...this.library.models].map(({ key, name, size, license, source, note, custom, memRecommended, memMinimum }) => ({
        key, name, size, license, source, note, custom, memRecommended, memMinimum,
        fit: custom ? fitOfFile(this.memoryGB, size) : fitOf(this.memoryGB, { memRecommended, memMinimum }),
        ...this.local[key],
      })),
      download: this.download && publicJob(this.download),
      engine: this.engine,
      useGpu: this.settings.useGpu,
      selected: this.settings.selected,
      files: Object.fromEntries([...this.files].map(([id, f]) => [id, publicFile(f)])),
      // 파일을 썼지만 지금은 글이 없는 대화(앱을 다시 켠 뒤).
      search: {
        provider: this.settings.searchProvider,
        on: [...this.searching],
        ready: Object.fromEntries(PROVIDERS.map((p) => [p, this.searchReady(p)])),
        directAck: this.settings.directAck,
        exaConsent: this.settings.exaConsent,
        // 키 값은 화면에 보내지 않는다.
        tavilyKey: this.secrets.status('tavily'),
      },
      // 보내기 전에 하는 일(검색어 만들기)과 확인을 기다리는 검색어.
      preparing: this.preparingStage,
      confirm: this.confirming && { conversationId: this.confirming.conversationId, query: this.confirming.query, provider: this.confirming.provider },
      needsFile: this.history.conversations.filter((c) => c.file && !this.files.has(c.id)).map((c) => c.id),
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
    const model = this.find(key)
    if (!model || model.custom === 'file' || this.local[key].installed || ['downloading', 'verifying'].includes(this.download?.status)) return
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
    await rm(`${this.modelPath(this.find(job.key))}.part`, { force: true })
    this.download = null
    await this.scan()
    this.push()
  }

  async open(key, { gpu = this.settings.useGpu } = {}) {
    const model = this.find(key)
    if (!model) return
    await this.scan()
    if (!this.local[key].installed) return this.push() // 파일이 없어진 것은 목록이 알려 준다.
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
        modelFile: path.basename(this.modelPath(model)),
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
      await this.resection()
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

  /** 받은 파일을 지우거나(추천·직접 추가) 목록에서만 뺀다(PC의 파일). 대화 기록은 남는다. */
  async remove(key) {
    const model = this.find(key)
    if (!model) return
    if (this.download?.key === key) {
      if (['downloading', 'verifying'].includes(this.download.status)) return
      this.download = null
    }
    if (this.engine.key === key) {
      // 파일을 잡고 있는 서버를 먼저 끝낸다(Windows는 열린 파일을 지울 수 없다).
      this.stopChat()
      this.opening?.abort.abort()
      this.opening = null
      await this.llama.stop()
      this.engine = { status: 'idle' }
    }
    if (this.settings.selected === key) await this.save({ selected: null })
    if (model.custom !== 'file') await rm(path.dirname(this.modelPath(model)), { recursive: true, force: true })
    if (model.custom) {
      await this.library.remove(key)
      delete this.local[key]
    }
    await this.scan()
    this.push()
  }

  async findFiles(input) {
    try {
      this.listing = await listGguf(input, this.downloadFetch)
      return { files: this.listing.files.map(({ name, size }) => ({ name, size })) }
    } catch (error) {
      if (!(error instanceof HfError)) throw error
      this.listing = null
      return { error: error.code }
    }
  }

  /** 방금 찾은 목록의 파일만 받는다. 화면이 보낸 주소는 쓰지 않는다. */
  async addFromRepo(name) {
    const file = this.listing?.files.find((f) => f.name === name)
    if (!file) return null
    const model = hfModel(this.listing, file)
    // 받아 둔 파일과 크기는 같고 내용이 바뀐 새 revision이면, 기록을 실제 파일(옛 revision)에 맞춰 둔다.
    const old = this.library.find(model.key)
    if (old && old.sha256 !== model.sha256) {
      await this.scan()
      if (this.local[old.key].installed && old.size === model.size) return old.key
      await rm(`${this.modelPath(old)}.part`, { force: true })
    }
    await this.library.put(model)
    await this.scan()
    this.push()
    if (!this.local[model.key].installed) void this.startDownload(model.key)
    return model.key
  }

  /** PC의 GGUF를 복사하지 않고 경로만 기록한다. replaceKey는 사라진 파일을 다시 찾을 때 쓴다. */
  async importFile(file, replaceKey) {
    try {
      // 앱이 받은 모델을 PC 파일로도 등록하면, 그 모델을 지울 때 함께 사라진다.
      const inside = path.relative(path.join(this.dataDir, 'models'), file)
      if (inside && !inside.startsWith(`..${path.sep}`) && !path.isAbsolute(inside)) throw new ImportError('OWN')
      const size = await inspectGguf(file)
      const same = this.library.models.find((m) => m.custom === 'file' && m.path === file)
      const model = fileModel(file, size, replaceKey ?? same?.key)
      await this.library.put(model)
      await this.scan()
      this.push()
      return { key: model.key }
    } catch (error) {
      if (!(error instanceof ImportError)) throw error
      return { error: error.code }
    }
  }

  /** 토큰 수는 모델마다 다르다. 연 모델이 없으면 글자 수로 어림하고, 열리면 다시 나눈다. */
  async sectionsOf(text) {
    const ready = this.engine.status === 'ready'
    const count = ready ? (part) => countText(this.server, part) : (part) => part.length
    return { sections: await splitSections(text, count), model: ready ? this.engine.key : null }
  }

  async resection() {
    for (const { file } of this.files.values()) {
      if (!file || file.model === this.engine.key) continue
      Object.assign(file, await this.sectionsOf(file.text))
      file.section = Math.min(file.section, file.sections.length - 1)
    }
    this.push()
  }

  /** 대화에 파일 하나를 붙인다. 읽지 못하면 앞서 붙인 파일은 그대로 둔다. */
  async attach(conversationId, filePath) {
    const id = this.history.find(conversationId)?.id ?? ''
    // 파일을 붙이면 검색은 꺼진다.
    this.searching.delete(id)
    const entry = this.files.get(id) ?? {}
    this.files.set(id, entry)
    entry.reading?.abort.abort()
    const reading = { name: path.basename(filePath), abort: new AbortController() }
    entry.reading = reading
    delete entry.error
    this.push()
    let result = await this.extract(filePath, reading.abort.signal)
    let split
    if (!result.error) split = await this.sectionsOf(result.text)
    // 그사이 취소했거나 다른 파일을 골랐다.
    if (entry.reading !== reading || reading.abort.signal.aborted) return
    delete entry.reading
    if (result.error) entry.error = result.error
    else entry.file = { name: reading.name, text: result.text, ...split, section: 0, replaced: Boolean(entry.file) }
    this.push()
  }

  cancelAttach(conversationId) {
    const entry = this.files.get(conversationId ?? '')
    if (!entry) return
    entry.reading?.abort.abort()
    delete entry.reading
    delete entry.error
    if (!entry.file) this.files.delete(conversationId ?? '')
    this.push()
  }

  /** [빼기]. 다시 켠 뒤의 "다시 붙여 주세요"도 함께 지운다. */
  async detach(conversationId) {
    this.files.get(conversationId ?? '')?.reading?.abort.abort()
    this.files.delete(conversationId ?? '')
    const conversation = this.history.find(conversationId)
    if (conversation?.file) {
      delete conversation.file
      await this.history.save()
    }
    this.push()
  }

  setSection(conversationId, section) {
    const file = this.files.get(conversationId ?? '')?.file
    if (!file || !Number.isInteger(section) || section < 1 || section > file.sections.length) return
    file.section = section - 1
    this.push()
  }

  searchReady(provider = this.settings.searchProvider) {
    if (provider === 'direct') return this.settings.directAck
    if (provider === 'exa') return this.settings.exaConsent
    if (provider === 'tavily') return Boolean(this.secrets.status('tavily'))
    return provider === 'wikipedia'
  }

  /** @returns {boolean|'setup'} 'setup'은 고른 도구에 안내 확인·동의·키가 먼저 필요한 것 */
  setSearch(conversationId, on) {
    const id = this.history.find(conversationId)?.id ?? ''
    if (on && !this.searchReady()) return 'setup'
    if (on) this.searching.add(id)
    else this.searching.delete(id)
    this.push()
    return true
  }

  /** 검색 설정 저장. directAck·exaConsent는 이용자가 안내를 보고 누른 경우에만 넘어온다. */
  async configureSearch({ provider, directAck, exaConsent } = {}) {
    if (!PROVIDERS.includes(provider)) return false
    const patch = { searchProvider: provider }
    if (provider === 'direct' && directAck) patch.directAck = true
    if (provider === 'exa' && exaConsent) patch.exaConsent = true
    await this.save(patch)
    if (!this.searchReady()) this.searching.clear()
    this.push()
    return this.searchReady()
  }

  async setSearchKey(key) {
    const value = String(key ?? '').trim()
    if (!value || /[^\x21-\x7e]/.test(value)) return false
    await this.secrets.set('tavily', value)
    this.push()
    return true
  }

  async removeSearchKey() {
    await this.secrets.remove('tavily')
    if (!this.searchReady()) this.searching.clear()
    this.push()
  }

  /** 확인 대화상자의 답. 글은 그 검색어로, null은 검색 없이, false는 취소. */
  confirmQuery(answer) {
    this.confirming?.resolve(typeof answer === 'string' ? answer.trim() || false : answer === null ? null : false)
  }

  /** 출처는 저장해 둔 http·https 주소만 연다. */
  sourceUrl(conversationId, messageId, index) {
    const message = this.history.find(conversationId)?.messages.find((m) => m.id === messageId)
    const url = message?.record?.sources?.[index]?.url
    return /^https?:\/\//i.test(url ?? '') ? url : null
  }

  /**
   * 이 질문에 웹을 쓸지 정한다. 주소가 든 질문은 검색하지 않는다.
   * options.web=false는 웹을 쓰지 않는 것([검색 없이 답 받기], [읽지 않기]).
   */
  planWeb(conversationId, question, { web = true } = {}) {
    if (!web) return null
    const urls = findUrls(question)
    if (urls.length) return { type: 'url', urls: urls.slice(0, MAX_URLS) }
    if (!this.searching.has(conversationId) || !this.searchReady()) return null
    return { type: 'search', provider: this.settings.searchProvider }
  }

  /**
   * 보내기 전 단계. 질문이 들어가는지 보고, 파일을 쓴 대화의 검색은 검색어를 확인받는다.
   * refused는 이용자가 웹을 거부한 것([읽지 않기], [검색 없이 답 받기]). 답에 남겨 다시 답 받기에도 지킨다.
   * @returns 'long' | 'long-web'(웹 자료를 넣을 자리가 없음) | false(취소) | {web, refused}
   */
  async before(conversation, id, messages, question, options) {
    const file = this.files.get(id)?.file
    const base = await this.assemble(messages, question, { file })
    if (!base) return 'long'
    let web = this.planWeb(id, question, options)
    const refused = options?.web === false
    if (web && (await this.roomFor(base.system, question)) < MIN_WEB_ROOM) return 'long-web'
    const usesFile = Boolean(file || conversation?.file || conversation?.messages.some((m) => m.record?.file))
    if (web?.type !== 'search' || !usesFile) return { web, refused }

    const abort = new AbortController()
    this.chat = abort
    this.preparingStage = { conversationId: id, stage: 'query' }
    this.push()
    try {
      const query = await makeQuery(this.server, this.questions(messages, question), abort.signal)
      if (abort.signal.aborted) return false
      const answer = await new Promise((resolve) => {
        abort.signal.addEventListener('abort', () => resolve(false))
        this.preparingStage = null
        this.confirming = { conversationId: id, query, provider: web.provider, resolve }
        this.push()
      })
      if (answer === false || abort.signal.aborted) return false
      return answer === null ? { web: null, refused: true } : { web: { ...web, query: answer } }
    } finally {
      this.confirming = null
      this.preparingStage = null
      if (this.chat === abort) this.chat = null
      this.push()
    }
  }

  /** 지시문과 질문을 뺀 뒤 웹 자료에 쓸 수 있는 토큰 수 */
  async roomFor(system, question) {
    return PROMPT_LIMIT - (await countText(this.server, `${system}\n${question}`)) - 250
  }

  questions(messages, question) {
    return [...messages.filter((m) => m.role === 'user').map((m) => m.content), question]
  }

  /** 자료를 넣은 지시문과 앞 대화를 예산에 맞춘다. 질문 하나가 예산을 넘으면 null. */
  async assemble(messages, question, input, signal) {
    const { blocks, record } = await prepareTools(input, signal)
    const system = [SYSTEM_PROMPT, ...blocks].join('\n\n')
    const fitted = await fitHistory(this.server, system, [...contextFor(messages), { role: 'user', content: question }])
    return fitted && { ...fitted, system, record }
  }

  /**
   * 질문을 받아 답을 시작한다. conversationId가 없으면 새 대화다.
   * @returns {Promise<boolean|'long'>} 'long'은 질문이 문맥에 들어가지 않는 것
   */
  async send(conversationId, text, options) {
    const question = String(text ?? '').trim()
    if (!question) return false
    return this.ask(async () => {
      const found = this.history.find(conversationId)
      const id = found?.id ?? ''
      if (this.files.get(id)?.reading) return false
      const messages = found?.messages ?? []
      const plan = await this.before(found, id, messages, question, options)
      if (typeof plan !== 'object') return plan
      const conversation = found ?? this.history.create(question)
      if (!found) {
        const attached = this.files.get('')
        if (attached) {
          this.files.delete('')
          this.files.set(conversation.id, attached)
        }
        if (this.searching.delete('')) this.searching.add(conversation.id)
      }
      this.startAnswer(conversation, question, plan)
      return true
    })
  }

  /** 끝까지 받지 못한 마지막 답(검색·읽기 실패 포함)을 지우고 같은 질문을 다시 보낸다. */
  async retry(conversationId, options) {
    return this.ask(async () => {
      const conversation = this.history.find(conversationId)
      const [question, answer] = conversation?.messages.slice(-2) ?? []
      if (!['error', 'failed'].includes(answer?.status)) return false
      // 파일을 쓴 대화를 다시 켰으면 파일을 다시 붙이기 전에는 다시 묻지 않는다.
      const usedFile = answer.record?.file || answer.usedFile
      if (usedFile && conversation.file && !this.files.get(conversation.id)?.file) return false
      const messages = conversation.messages.slice(0, -2)
      const web = options?.web !== false && !answer.noWeb
      const plan = await this.before(conversation, conversation.id, messages, question.content, { web })
      if (typeof plan !== 'object') return plan
      conversation.messages.splice(-2)
      this.startAnswer(conversation, question.content, plan)
      return true
    })
  }

  /** 답을 준비하는 동안 두 번째 질문을 받지 않는다. 그사이 모델이 바뀌면 보내지 않는다. */
  async ask(run) {
    if (this.engine.status !== 'ready' || this.chat || this.preparing) return false
    this.preparing = true
    try {
      return await run()
    } finally {
      this.preparing = false
    }
  }

  startAnswer(conversation, question, plan) {
    this.answering = Promise.allSettled([this.answering, this.answer(conversation, question, plan)])
  }

  async answer(conversation, question, { web, refused }) {
    const abort = new AbortController()
    this.chat = abort
    const server = this.server
    const model = this.find(this.engine.key)
    const file = this.files.get(conversation.id)?.file
    const messages = [...conversation.messages]
    const answer = { id: randomUUID(), role: 'assistant', content: '', status: 'writing', model: model.key, modelName: model.name, ...(refused && { noWeb: true }) }
    if (file) conversation.file = { name: file.name, section: file.section + 1, sections: file.sections.length }
    conversation.messages.push({ id: randomUUID(), role: 'user', content: question }, answer)
    const event = { conversationId: conversation.id, id: answer.id }
    const progress = (value) => {
      answer.progress = value && { ...value, since: Date.now() }
      this.emitChat({ ...event, type: 'progress', patch: { progress: answer.progress } })
    }
    const finish = (patch) => {
      delete answer.progress
      Object.assign(answer, patch)
      this.emitChat({ ...event, type: 'done', patch: { ...patch, progress: null } })
    }
    this.emitChat({ type: 'start', conversation })
    this.push()
    try {
      await this.history.save()
      let prepared
      try {
        prepared = await this.gather(server, messages, question, { file, web }, progress, abort.signal)
      } catch (error) {
        if (!web) throw error
        const code = abort.signal.aborted ? 'STOPPED' : error instanceof WebError ? error.code : web.type === 'url' ? 'READ' : 'NETWORK'
        finish({ status: 'failed', problem: { kind: web.type, code: code === 'TIMEOUT' ? (web.type === 'url' ? 'READ' : 'NETWORK') : code }, ...(file && { usedFile: true }) })
        return
      }
      const { system, history, truncated, record } = prepared
      if (record) {
        answer.record = record
        this.emitChat({ ...event, type: 'progress', patch: { record } })
      }
      if (web) progress({ stage: 'generate' })
      const result = await streamChat({
        port: server.port,
        apiKey: server.apiKey,
        messages: history,
        system,
        maxTokens: record ? ANSWER_TOKENS : undefined,
        signal: abort.signal,
        onDelta: (text) => {
          answer.content += text
          this.emitChat({ ...event, type: 'delta', text })
        },
      })
      // 자료를 넣은 답은 입력이 길어 모델 속도 비교에서 뺀다.
      if (!result.stopped && !record) this.speeds = [...this.speeds, `${model.name}: ${speedLine(result.firstMs, result.tps)}`].slice(-5)
      finish({ status: result.stopped ? 'stopped' : 'done', firstMs: result.firstMs, tps: result.tps, truncated: truncated || result.truncated })
    } catch (error) {
      this.lastError = `생성 실패: ${error.message}`
      finish({ status: 'error' })
    } finally {
      if (this.chat === abort) this.chat = null
      await this.history.save().catch((error) => (this.lastError = `대화 저장 실패: ${error.message}`))
    }
  }

  /** 검색어를 만들고(확인받은 것이 없으면) 도구를 실행해 자료를 모은다. */
  async gather(server, messages, question, { file, web }, onProgress, signal) {
    if (!web) return this.assemble(messages, question, { file })
    const plain = await this.assemble(messages, question, { file })
    const room = await this.roomFor(plain.system, question)
    if (web.type === 'search' && !web.query) {
      onProgress({ stage: 'query' })
      web = { ...web, query: await makeQuery(server, this.questions(messages, question), signal) }
    }
    if (signal.aborted) throw new WebError('ABORT')
    // 켬 상태는 확인했지만 그사이 동의·키가 없어졌으면 요청을 만들지 않는다.
    if (web.type === 'search') {
      if (!this.searchReady(web.provider)) throw new WebError('KEY')
      if (web.provider === 'tavily') web = { ...web, key: this.secrets.get('tavily') }
    }
    this.readPage ??= pageReader(this.net, this.extractPage)
    const context = { net: this.net, search: this.search, readPage: this.readPage, count: (text) => countText(server, text), room: Math.max(200, room), question, onProgress }
    const prepared = await this.assemble(messages, question, { file, web, context }, signal)
    if (!prepared) throw new WebError(web.type === 'url' ? 'READ' : 'EMPTY')
    return prepared
  }

  async grade(conversationId, messageId, grade) {
    const message = this.history.find(conversationId)?.messages.find((m) => m.id === messageId)
    if (!message || message.role !== 'assistant' || ![null, 'good', 'bad'].includes(grade)) return
    message.grade = grade ?? undefined
    await this.history.save()
  }

  exportText() {
    return exportText(this.history.conversations, this.state().models)
  }

  stopChat() {
    this.chat?.abort()
    this.chat = null
  }

  /** 끝내기 전에 남은 저장을 마친다. 멈춘 답은 마무리하면서 저장하므로 먼저 기다린다. */
  async flush() {
    await this.answering
    await flushWrites()
  }
}
