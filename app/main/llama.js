// llama-server 프로세스 관리. 127.0.0.1 + 실행마다 새 API 키.
import { execFile, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { promisify } from 'node:util'

const run = promisify(execFile)
const LOG_LIMIT = 600
const GPU_BUFFER = /^(Vulkan|MTL|Metal)/

// 앱이 강제로 끝나면 종료 코드가 돌지 않으므로 감시 프로세스를 둔다. 앱이 죽으면 파이프가 닫히고 그때 대상을 끝낸다.
// Windows는 Node(libuv)가 자식 프로세스를 job object에 묶어 함께 끝내므로 따로 두지 않는다.
const WATCH = 'cat >/dev/null; kill "$0" || exit 0; for i in 1 2 3 4; do sleep 1; kill -0 "$0" || exit 0; done; kill -9 "$0"'

export function watchOrphan(child) {
  if (process.platform === 'win32' || !child.pid) return
  const guard = spawn('/bin/sh', ['-c', WATCH, String(child.pid)], { stdio: ['pipe', 'ignore', 'ignore'], detached: true })
  guard.on('error', () => {})
  guard.stdin.on('error', () => {})
  guard.unref()
  // 대상이 먼저 끝나면 감시를 거둔다. 남겨 두면 다시 쓰인 PID를 끝낼 수 있다.
  child.once('exit', () => guard.kill('SIGKILL'))
}

const freePort = () =>
  new Promise((resolve, reject) => {
    const server = createServer()
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      server.close(() => resolve(port))
    })
  })

/** 로그에서 실제로 모델을 올린 장치를 읽는다. */
export function parseDevice(lines) {
  const buffers = new Set()
  const names = new Map()
  for (const line of lines) {
    const buffer = /load_tensors:\s+(\S+) model buffer size/.exec(line)
    if (buffer) buffers.add(buffer[1])
    const device = /-\s+((?:Vulkan|MTL|Metal)\d*)\s*:\s*(.+?)\s*\(\d+ MiB/.exec(line)
    if (device) names.set(device[1], device[2])
  }
  const gpu = [...buffers].find((name) => GPU_BUFFER.test(name))
  if (!gpu) return { gpu: false, label: 'CPU' }
  const id = gpu.replace(/_.*$/, '')
  const found = names.get(id) ?? [...names.values()][0]
  return { gpu: true, label: found ? `GPU (${found})` : `GPU (${id})` }
}

export class LlamaServer {
  constructor({ binPath, onExit = () => {} }) {
    this.binPath = binPath
    this.onExit = onExit
    this.child = null
    this.log = []
  }

  async listDevices() {
    try {
      const { stdout } = await run(this.binPath, ['--list-devices'], { timeout: 20000, windowsHide: true })
      return stdout.trim()
    } catch (error) {
      return `장치 목록을 읽지 못함: ${error.message.split('\n')[0]}`
    }
  }

  /** modelDir을 작업 폴더로 두고 파일명만 넘긴다. 사용자 이름이 한글인 경로를 인자로 넘기지 않기 위해서다. */
  async start({ modelDir, modelFile, gpu = true, signal, timeoutMs = 10 * 60 * 1000 }) {
    await this.stop()
    const port = await freePort()
    const apiKey = randomBytes(24).toString('hex')
    // 모델을 바꾸는 사이에 취소된 열기가 서버를 띄우지 않게 한다.
    if (signal?.aborted) throw new Error('모델 열기를 취소했습니다.')
    const args = ['--host', '127.0.0.1', '--port', String(port), '-m', modelFile, '-c', '8192', '-np', '1',
      '--jinja', '--reasoning', 'off', '--no-ui', '-lv', '4']
    if (!gpu) args.push('--device', 'none')

    this.log = []
    const child = spawn(this.binPath, args, {
      cwd: modelDir,
      env: { ...process.env, LLAMA_API_KEY: apiKey },
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    })
    this.child = child
    watchOrphan(child)
    let exited = null
    let ready = false
    const collect = (stream) => {
      let rest = ''
      stream.setEncoding('utf8')
      stream.on('data', (data) => {
        const lines = (rest + data).split(/\r?\n/)
        rest = lines.pop()
        this.log.push(...lines)
        // 장치 정보는 앞부분에 있으므로 처음 200줄은 남기고 중간을 버린다.
        if (this.log.length > LOG_LIMIT) this.log.splice(200, this.log.length - LOG_LIMIT)
      })
    }
    collect(child.stdout)
    collect(child.stderr)
    const finish = (reason) => {
      if (exited !== null) return
      exited = reason
      if (this.child === child) {
        this.child = null
        if (ready) this.onExit(reason)
      }
    }
    child.on('error', (error) => finish(error.message))
    child.on('exit', (code, sig) => finish(sig ?? code))

    const began = Date.now()
    const base = `http://127.0.0.1:${port}`
    for (;;) {
      if (signal?.aborted) {
        // 그사이 다른 열기가 띄운 서버는 건드리지 않고 자기 프로세스만 끝낸다.
        await this.stop(child)
        throw new Error('모델 열기를 취소했습니다.')
      }
      if (exited !== null) throw new Error(`llama-server가 종료됐습니다 (${exited}).`)
      if (Date.now() - began > timeoutMs) {
        await this.stop(child)
        throw new Error('모델을 여는 시간이 너무 오래 걸립니다.')
      }
      try {
        const health = await fetch(`${base}/health`, { signal: AbortSignal.timeout(2000) })
        // 키가 필요한 주소까지 확인해 같은 포트의 다른 서버를 거른다.
        if (health.ok) {
          const props = await fetch(`${base}/props`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(2000),
          })
          if (props.ok) break
        }
      } catch {
        // 아직 뜨는 중
      }
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
    ready = true
    return { port, apiKey, device: parseDevice(this.log), loadMs: Date.now() - began }
  }

  async stop(child = this.child) {
    if (!child) return
    if (this.child === child) this.child = null
    if (child.exitCode !== null || child.signalCode !== null) return
    const gone = new Promise((resolve) => child.once('exit', resolve))
    child.kill()
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000)
    await gone
    clearTimeout(timer)
  }

  /** 앱이 끝날 때 기다리지 않고 종료시킨다. */
  killNow() {
    this.child?.kill('SIGKILL')
    this.child = null
  }
}
