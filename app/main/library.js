// 사용자가 더한 모델(Hugging Face 직접 추가, PC의 파일). PC의 library.json에 둔다.
import { createHash } from 'node:crypto'
import { open } from 'node:fs/promises'
import path from 'node:path'
import { safeName } from './hf.js'
import { isObject, readList, writeJson } from './store.js'

const shortHash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16)
const stem = (file) => file.replace(/\.gguf$/i, '')

export class ImportError extends Error {
  /** @param {'NOT_GGUF'|'SPLIT'|'MISSING'|'OWN'} code */
  constructor(code) {
    super(code)
    this.code = code
  }
}

/** 앞 4바이트가 GGUF인지 보고 크기를 돌려준다. */
export async function inspectGguf(file) {
  if (/-\d{5}-of-\d{5}\.gguf$/i.test(file)) throw new ImportError('SPLIT')
  let handle
  try {
    handle = await open(file, 'r')
    const info = await handle.stat()
    const head = Buffer.alloc(4)
    await handle.read(head, 0, 4, 0)
    if (!info.isFile() || head.toString('latin1') !== 'GGUF') throw new ImportError('NOT_GGUF')
    return info.size
  } catch (error) {
    if (error instanceof ImportError) throw error
    throw new ImportError(error.code === 'ENOENT' ? 'MISSING' : 'NOT_GGUF')
  } finally {
    await handle?.close()
  }
}

export const hfModel = ({ repo, revision, license }, { name, size, sha256, url }) => {
  const file = safeName(name)
  return {
    key: `hf-${shortHash(`${repo}/${name}`)}`,
    custom: 'hf',
    name: stem(file),
    repo,
    revision,
    file,
    url,
    size,
    sha256,
    license: license ?? '저장소에서 확인',
    source: '직접 추가',
    note: repo,
  }
}

export const fileModel = (file, size, key = `file-${shortHash(file)}`) => ({
  key,
  custom: 'file',
  name: stem(path.basename(file)),
  path: file,
  size,
  license: '확인 안 함',
  source: 'PC 파일',
  note: file,
})

const isModel = (m) =>
  isObject(m) &&
  typeof m.key === 'string' &&
  typeof m.name === 'string' &&
  (m.custom === 'file' ? typeof m.path === 'string' : m.custom === 'hf' && /^hf-[0-9a-f]+$/.test(m.key) && typeof m.file === 'string')

export class Library {
  constructor(file) {
    this.file = file
    this.models = []
  }

  async load() {
    this.models = await readList(this.file, 'models', isModel)
  }

  find(key) {
    return this.models.find((m) => m.key === key)
  }

  /** 같은 키가 있으면 바꾼다. */
  async put(model) {
    const at = this.models.findIndex((m) => m.key === model.key)
    if (at < 0) this.models.push(model)
    else this.models[at] = model
    await writeJson(this.file, { models: this.models })
  }

  async remove(key) {
    this.models = this.models.filter((m) => m.key !== key)
    await writeJson(this.file, { models: this.models })
  }
}
