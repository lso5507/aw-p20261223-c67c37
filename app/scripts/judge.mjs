// CI 판정 기준: 한글 음절이 있고 다른 문자가 섞이지 않음. 품질 판정이 아니다.
export function judgeKorean(text) {
  if ((text.match(/[가-힣]/g)?.length ?? 0) < 10) return '한글 답이 아닙니다.'
  const foreign = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Cyrillic}\p{Script=Arabic}\p{Script=Thai}\p{Script=Devanagari}]/gu)
  return foreign ? `다른 문자가 섞였습니다: ${foreign.slice(0, 10).join('')}` : null
}
