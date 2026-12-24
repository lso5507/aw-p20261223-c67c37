// 열어도 되는 주소인지 본다. 인터넷에 공개된 http·https(80·443)만 허용한다.
import ipaddr from 'ipaddr.js'

/** code: BLOCKED(내부망·형식) NOT_ALLOWED(읽지 않는 곳) NETWORK TIMEOUT TYPE READ KEY LIMIT EMPTY ABORT */
export class WebError extends Error {
  constructor(code) {
    // 메시지에는 주소·검색어를 넣지 않는다. 진단 정보에 남을 수 있다.
    super(code)
    this.code = code
  }
}

export function publicIp(address) {
  try {
    // IPv4를 품은 IPv6는 IPv4로 풀어 본다.
    const ip = ipaddr.process(address)
    // IPv6는 지금 할당되는 공인 대역(2000::/3)만 받는다. ::127.0.0.1 같은 옛 표기가 unicast로 잡힌다.
    return ip.range() === 'unicast' && (ip.kind() === 'ipv4' || ip.match(ipaddr.parse('2000::'), 3))
  } catch {
    return false
  }
}

export const hostOf = (url) => url.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase()

/** 네이버는 AI 입력을 약관으로 금지하므로 본문을 열지 않는다. */
export const isNaver = (url) => /(^|\.)(naver\.com|naver\.me|naver\.net|naver\.co\.kr)$/.test(hostOf(url))

export function checkUrl(input, { isPublic = publicIp, ports = ['', '80', '443'] } = {}) {
  let url
  try {
    url = new URL(input)
  } catch {
    throw new WebError('BLOCKED')
  }
  const host = hostOf(url)
  const literal = ipaddr.isValid(host)
  const bad =
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password ||
    !ports.includes(url.port) ||
    (literal ? !isPublic(host) : !host.includes('.') || /\.(local|localhost|internal|home\.arpa)$/.test(host))
  if (bad) throw new WebError('BLOCKED')
  return url
}
