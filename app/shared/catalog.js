// 추천 목록. revision·크기·SHA-256은 docs/design/feasibility.md 5절의 고정값이다.
// 구간 2에서 나머지 6개를 같은 모양으로 추가한다.
const HF = 'https://huggingface.co'

const entry = ({ repo, revision, file, ...rest }) => ({
  ...rest,
  repo,
  revision,
  file,
  url: `${HF}/${repo}/resolve/${revision}/${file}`,
})

export const CATALOG = [
  entry({
    key: 'gemma4-e4b',
    name: 'Gemma 4 E4B',
    repo: 'google/gemma-4-E4B-it-qat-q4_0-gguf',
    revision: '4b4a2c1d584be7264f87aac328a1bc739ce81b6c',
    file: 'gemma-4-E4B_q4_0-it.gguf',
    size: 5154941280,
    sha256: '676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee',
    memRecommended: 16,
    memMinimum: 8,
    license: 'Apache-2.0',
    source: 'Google 공식',
    note: '답이 긴 편이고 맞춤법이 틀릴 때가 있음',
  }),
  entry({
    key: 'gemma4-e2b',
    name: 'Gemma 4 E2B',
    repo: 'google/gemma-4-E2B-it-qat-q4_0-gguf',
    revision: '675cff42a74c774d6cb76f76d8eacb49b48c9b93',
    file: 'gemma-4-E2B_q4_0-it.gguf',
    size: 3349516256,
    sha256: 'fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634',
    memRecommended: 8,
    memMinimum: 8,
    license: 'Apache-2.0',
    source: 'Google 공식',
    note: '빠른 대신 설명이 빠질 수 있음',
  }),
]

export const findModel = (key) => CATALOG.find((m) => m.key === key)
