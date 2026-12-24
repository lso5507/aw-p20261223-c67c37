// 헤더 → meta → 엄격한 UTF-8 → CP949 순서로 글자 인코딩을 정한다.
import iconv from 'iconv-lite'

export function decodeBody(body, contentType = '') {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(body.subarray(0, 4096).toString('latin1'))?.[1]
  if (!charset) {
    try {
      // 크기 제한으로 마지막 글자가 잘렸을 수 있어 끝 몇 바이트는 빼고 본다.
      new TextDecoder('utf-8', { fatal: true }).decode(body.subarray(0, Math.max(0, body.length - 4)), { stream: true })
      charset = 'utf-8'
    } catch {
      charset = 'cp949'
    }
  }
  if (/^(euc-kr|ks_c_5601.*|ksc5601|x-windows-949|ms949)$/i.test(charset)) charset = 'cp949'
  return iconv.decode(body, iconv.encodingExists(charset) ? charset : 'utf-8')
}

/** 폭 없는 글자를 지우고 빈 줄을 줄인다. */
export const cleanText = (text) =>
  String(text ?? '')
    .replace(/[\u00AD\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]|\p{Co}/gu, '')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n[\n ]*/g, '\n')
    .trim()
