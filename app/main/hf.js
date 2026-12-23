// Hugging Face 저장소의 GGUF 파일 목록. 로그인 없이 받을 수 있는 공개 저장소만 다룬다.
import path from 'node:path'

const HF = 'https://huggingface.co'

export class HfError extends Error {
  /** @param {'INPUT'|'NOT_FOUND'|'GATED'|'NONE'|'NET'} code */
  constructor(code) {
    super(code)
    this.code = code
  }
}

/** `조직/저장소` 또는 huggingface.co 주소만 받는다. */
export function parseRepo(input) {
  let text = String(input ?? '').trim()
  if (/^(https?:\/\/)?(www\.)?(huggingface\.co|hf\.co)\//i.test(text)) {
    text = text.replace(/^(https?:\/\/)?(www\.)?(huggingface\.co|hf\.co)\//i, '').split(/[?#]/)[0]
    text = text.split('/').slice(0, 2).join('/')
  }
  text = text.replace(/\/+$/, '')
  const parts = text.split('/')
  if (parts.length !== 2 || !parts.every((p) => /^[\w.-]+$/.test(p) && !/^\.+$/.test(p))) throw new HfError('INPUT')
  return text
}

/** 저장 파일 이름. 경로와 Windows에서 쓸 수 없는 문자를 없앤다. */
export const safeName = (file) => path.posix.basename(file.replaceAll('\\', '/')).replace(/[<>:"|?*\x00-\x1f]/g, '_')

const nextPage = (header) => /<([^>]+)>;\s*rel="next"/.exec(header ?? '')?.[1]

export async function listGguf(input, fetchImpl = fetch) {
  const repo = parseRepo(input)
  const get = async (url) => {
    let response
    try {
      response = await fetchImpl(url, { signal: AbortSignal.timeout(20000) })
    } catch {
      throw new HfError('NET')
    }
    // 로그인하지 않으면 없는 저장소도 401로 답한다.
    if (response.status === 401 || response.status === 404) throw new HfError('NOT_FOUND')
    if (response.status === 403) throw new HfError('GATED')
    if (!response.ok) throw new HfError('NET')
    try {
      return { body: await response.json(), link: response.headers.get('link') }
    } catch {
      throw new HfError('NET')
    }
  }

  const { body: info } = await get(`${HF}/api/models/${repo}`)
  if (info.gated || info.private) throw new HfError('GATED')
  const revision = info.sha
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new HfError('NET')
  const license = info.cardData?.license ?? info.tags?.find((t) => t.startsWith('license:'))?.slice(8) ?? null

  const files = []
  let url = `${HF}/api/models/${repo}/tree/${revision}?recursive=true`
  for (let page = 0; url && page < 20; page++) {
    const { body, link } = await get(url)
    for (const item of body) {
      const name = item.path
      const sha256 = item.lfs?.oid
      const size = item.lfs?.size ?? item.size
      // 그림 입력용(mmproj)과 여러 파일로 나뉜 GGUF는 지원하지 않는다. 해시가 없는 파일은 확인할 수 없어 뺀다.
      if (item.type !== 'file' || !/\.gguf$/i.test(name) || /mmproj/i.test(name) || /-\d{5}-of-\d{5}/.test(name)) continue
      if (!/^[0-9a-f]{64}$/.test(sha256 ?? '') || !(size > 0)) continue
      files.push({ name, size, sha256, url: `${HF}/${repo}/resolve/${revision}/${name.split('/').map(encodeURIComponent).join('/')}` })
    }
    const next = nextPage(link)
    url = next?.startsWith(`${HF}/`) ? next : null
  }
  if (!files.length) throw new HfError('NONE')
  return { repo, revision, license, files: files.sort((a, b) => a.size - b.size) }
}
