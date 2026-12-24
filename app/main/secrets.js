// API 키. OS 암호화(safeStorage)로만 디스크에 남긴다. 암호화를 쓸 수 없으면 이번 실행에만 둔다.
// safeStorage는 키를 쓸 때만 부른다(Mac의 키체인 확인 창이 검색을 안 쓰는 사람에게 뜨지 않게).
import { isObject, readJson, writeJson } from './store.js'

export class Secrets {
  constructor(file, safeStorage) {
    this.file = file
    this.safe = safeStorage
    this.saved = {}
    this.memory = {}
  }

  async load() {
    const data = await readJson(this.file)
    this.saved = isObject(data) ? data : {}
  }

  /** @returns {'saved'|'memory'|null} 키를 어디에 두었는지. 값은 돌려주지 않는다. */
  status(name) {
    return this.memory[name] ? 'memory' : this.saved[name] ? 'saved' : null
  }

  available() {
    if (!this.safe?.isEncryptionAvailable()) return false
    // Linux에서 열쇠 저장소가 없으면 평문과 다름없다.
    return this.safe.getSelectedStorageBackend?.() !== 'basic_text'
  }

  async set(name, value) {
    delete this.memory[name]
    delete this.saved[name]
    if (this.available()) this.saved[name] = this.safe.encryptString(value).toString('base64')
    else this.memory[name] = value
    await writeJson(this.file, this.saved)
  }

  get(name) {
    if (this.memory[name]) return this.memory[name]
    if (!this.saved[name]) return null
    try {
      return this.safe.decryptString(Buffer.from(this.saved[name], 'base64'))
    } catch {
      return null
    }
  }

  async remove(name) {
    delete this.memory[name]
    delete this.saved[name]
    await writeJson(this.file, this.saved)
  }
}
