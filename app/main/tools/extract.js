// 파일에서 글만 뽑는다. 네트워크와 한컴·PowerShell은 쓰지 않는다. 앱에서는 별도 프로세스(extract-worker.js)에서 돈다.
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'

export const EXTENSIONS = ['hwp', 'hwpx', 'pdf', 'docx', 'xlsx', 'txt', 'md', 'csv']
export const MAX_BYTES = 20 * 1024 * 1024
const PLAIN = new Set(['txt', 'md', 'csv'])
const CODES = { ENCRYPTED: 'ENCRYPTED', DRM_PROTECTED: 'ENCRYPTED', IMAGE_BASED_PDF: 'SCAN', UNSUPPORTED_FORMAT: 'FORMAT' }

export const extensionOf = (file) => path.extname(file).slice(1).toLowerCase()

/** 글 파일: BOM이 있으면 따르고, 없으면 엄격한 UTF-8, 아니면 CP949로 읽는다. */
export async function decodeText(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer)
  if (buffer[0] === 0xfe && buffer[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer)
  // 글 파일에는 0 바이트가 없다.
  if (buffer.includes(0)) return null
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    const { default: iconv } = await import('iconv-lite')
    return iconv.decode(buffer, 'cp949')
  }
}

async function parseDocument(buffer) {
  // kordoc을 불러오기 전에 정해야 한다.
  process.env.KORDOC_OFFLINE = '1'
  process.env.KORDOC_NO_HANCOM = '1'
  const { parse } = await import('kordoc')
  const result = await parse(buffer, { ocr: false })
  if (!result.success) return { error: CODES[result.code] ?? (result.isImageBased ? 'SCAN' : 'BROKEN') }
  // 그림 자리 표시는 모델에게 쓸모가 없다.
  const text = result.markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
  if (result.isImageBased && text.replace(/\s|<!--.*?-->/g, '').length < 20) return { error: 'SCAN' }
  return { text }
}

/** @returns {Promise<{text:string}|{error:'FORMAT'|'SCAN'|'ENCRYPTED'|'BROKEN'|'TOO_BIG'}>} */
export async function extractFile(file) {
  const ext = extensionOf(file)
  if (!EXTENSIONS.includes(ext)) return { error: 'FORMAT' }
  try {
    if ((await stat(file)).size > MAX_BYTES) return { error: 'TOO_BIG' }
    const buffer = await readFile(file)
    let result
    if (PLAIN.has(ext)) {
      const text = await decodeText(buffer)
      result = text === null ? { error: 'BROKEN' } : { text }
    } else {
      result = await parseDocument(buffer)
    }
    if (result.error) return result
    const text = result.text.replace(/\r\n?/g, '\n').trim()
    if (text) return { text }
    return { error: PLAIN.has(ext) ? 'BROKEN' : 'SCAN' }
  } catch {
    return { error: 'BROKEN' }
  }
}
