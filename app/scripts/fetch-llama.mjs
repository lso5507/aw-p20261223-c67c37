// 고정한 llama.cpp 배포본을 받아 SHA-256을 확인하고 vendor/llama/<platform-arch>/ 에 서버 실행에 필요한 것만 둔다.
// 사용: node scripts/fetch-llama.mjs [win32-x64|darwin-arm64|linux-arm64]
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { LLAMA_ASSETS, LLAMA_TAG } from '../main/llama-version.js'

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const target = process.argv[2] ?? `${process.platform}-${process.arch}`
const asset = LLAMA_ASSETS[target]
if (!asset) throw new Error(`지원하지 않는 대상: ${target}`)

const cache = path.join(root, 'vendor', 'cache')
const archive = path.join(cache, asset.name)
mkdirSync(cache, { recursive: true })
if (!existsSync(archive)) {
  const url = `https://github.com/ggml-org/llama.cpp/releases/download/${LLAMA_TAG}/${asset.name}`
  const response = await fetch(url)
  if (!response.ok) throw new Error(`내려받기 실패 ${response.status} ${url}`)
  writeFileSync(archive, Buffer.from(await response.arrayBuffer()))
}
const digest = createHash('sha256').update(await readFile(archive)).digest('hex')
if (digest !== asset.sha256) {
  rmSync(archive)
  throw new Error(`SHA-256 불일치: ${asset.name} ${digest}`)
}

const work = mkdtempSync(path.join(os.tmpdir(), 'llama-'))
if (asset.name.endsWith('.zip') && process.platform !== 'win32') {
  execFileSync('unzip', ['-q', archive, '-d', work])
} else {
  // Windows에서는 zip을 풀 수 있는 시스템 tar(bsdtar)를 지정한다.
  const tar = process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar'
  execFileSync(tar, ['-xf', archive, '-C', work])
}

const entries = readdirSync(work)
const source = entries.length === 1 && statSync(path.join(work, entries[0])).isDirectory() ? path.join(work, entries[0]) : work
const out = path.join(root, 'vendor', 'llama', target)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const name of readdirSync(source)) {
  const isServer = /^llama-server(\.exe)?$/.test(name)
  const isLibrary = /\.(dll|dylib|so)(\.[\d.]+)?$/.test(name) && !/-impl\.(dll|dylib|so)$/.test(name)
  const isServerImpl = /llama-server-impl\./.test(name)
  if (isServer || isLibrary || isServerImpl || /^LICENSE/.test(name)) {
    cpSync(path.join(source, name), path.join(out, name), { verbatimSymlinks: true })
  }
}
cpSync(path.join(root, 'licenses', 'llama.cpp-LICENSE.txt'), path.join(out, 'LICENSE-llama.cpp'))
// 공식 Windows 배포본에는 VC++ 런타임이 없다. 빌드 PC의 재배포 폴더(VC_REDIST_DIR)에서 함께 넣는다.
if (target === 'win32-x64' && process.env.VC_REDIST_DIR) {
  for (const dll of ['msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll']) {
    cpSync(path.join(process.env.VC_REDIST_DIR, dll), path.join(out, dll))
  }
}
rmSync(work, { recursive: true, force: true })
console.log(`llama.cpp ${LLAMA_TAG} ${target} -> ${path.relative(root, out)} (${readdirSync(out).length}개)`)
