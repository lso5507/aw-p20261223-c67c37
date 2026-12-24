// CI용: 패키지한 앱이 남긴 smoke 결과에서 문서 추출과 제외 패키지를 확인한다. 사용: node scripts/check-extraction.mjs <smoke.json>
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const { files, excludedPresent } = JSON.parse(readFileSync(process.argv[2], 'utf8'))
console.log(files, excludedPresent)
assert.deepEqual(excludedPresent, [], '넣지 않기로 한 패키지가 있습니다')
assert.equal(Object.keys(files).length, 8)
for (const [name, text] of Object.entries(files)) {
  // Mac은 파일 이름의 한글을 풀어 쓸(NFD) 수 있어 맞춰 비교한다.
  if (name.normalize('NFC') === '글 없음.pdf') assert.equal(text, 'SCAN', name)
  else assert.match(text, /말동무 추출 확인/, name)
}
