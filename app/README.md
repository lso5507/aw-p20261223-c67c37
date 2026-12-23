# 말동무(가칭)

실행: `cd app && npm ci && npm run fetch-llama && npx install-electron && npm start`
검사: `npm test`. 개발 서버(Linux)의 실제 흐름 검사는 `app/scripts/e2e.mjs`, 오류 화면·자동 스크롤·로컬 접속 검사는 `app/scripts/states.mjs` 머리말 참고.

시안 비교: `node scripts/compare-design.mjs` (결과 `docs/design/diff/`). 내려받기 속도: `node scripts/bench-download.mjs`.
