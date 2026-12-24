// 질문에 붙인 주소를 찾는다. 화면의 안내 줄과 메인의 읽기가 같은 함수를 쓴다.
export const MAX_URLS = 2

/** @returns {string[]} 찾은 주소 전부(중복 제외). 읽는 것은 앞의 MAX_URLS개다. */
export function findUrls(text) {
  const found = []
  for (let url of String(text ?? '').match(/https?:\/\/[^\s<>"'`]+/gi) ?? []) {
    for (let before; before !== url; ) {
      before = url
      url = url.replace(/[.,!?;:。\]}>]+$/, '')
      if (url.endsWith(')') && url.split('(').length < url.split(')').length) url = url.slice(0, -1)
      // "…/page를 요약해"처럼 붙여 쓴 조사는 뗀다. 한글 경로(/wiki/서울)는 남긴다.
      url = url.replace(/(?<=[A-Za-z0-9)%=&_-])[가-힣]+$/, '')
    }
    if (/^https?:\/\/[^/]/i.test(url) && !found.includes(url)) found.push(url)
  }
  return found
}

/** [읽지 않기]를 누른 때의 주소와 지금 입력의 주소가 같은지 본다. 주소를 바꾸면 다시 읽는다. */
export const skipsUrls = (skipped, draft) => skipped !== '' && skipped === findUrls(draft).join(' ')
