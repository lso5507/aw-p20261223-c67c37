// 한글 조합 중의 Enter는 글자를 확정하는 키이므로 전송하지 않는다. (keyCode 229 = IME 처리 중)
export function isSendKey(event) {
  if (event.key !== 'Enter' || event.shiftKey) return false
  const native = event.nativeEvent ?? event
  return !native.isComposing && native.keyCode !== 229
}
