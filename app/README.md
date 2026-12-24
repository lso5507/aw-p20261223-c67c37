# 말동무(가칭) 0.3.0

내 PC의 로컬 모델과 한글로 대화하는 시험판(Electron + llama.cpp). 파일 붙여 묻기, 웹 검색 4종, 주소 읽기를 지원한다. 사용자용 안내는 `docs/install.md`.

실행: `cd app && npm ci && npm run fetch-llama && npx install-electron && npm start`

## 구조

| 위치 | 내용 |
|---|---|
| `main/` | 상태·IPC(`controller.js`), 모델 서버(`llama.js`), 내려받기, 저장, 키(`secrets.js`) |
| `main/tools/` | 도구 등록부(`index.js`), 파일 추출, `search/`(제공자·검색어), `web/`(안전한 가져오기·본문 추출) |
| `renderer/`, `shared/` | 화면, 화면과 메인이 같이 쓰는 문구·규칙 |

## 검사

- `npm test`: 단위·흐름 검사. 외부 요청을 만들지 않는다.
- 개발 서버(Linux)의 실제 앱 + 실제 모델 검사: `scripts/e2e.mjs`(받기·대화·채점), `e2e-file.mjs`(파일), `e2e-web.mjs`(검색·주소, 실제 외부 요청이 나간다), `states.mjs`(오류 화면·로컬 접속). 사용법은 각 머리말.
- `scripts/check-extraction.mjs`: 패키지한 앱의 문서·본문 추출 확인(CI).
- `node scripts/compare-design.mjs`: 시안 비교(결과 `docs/design/diff/`). `--states`는 시안 없는 상태 캡처.
- `node scripts/bench-download.mjs`: 내려받기 속도.

## 배포

`build-v<버전>-<번호>` 태그를 push하면 `.github/workflows/build.yml`이 Windows·Mac 설치 파일을 만들어 검사하고 Release(pre-release)에 올린다. 안내문은 `docs/install.md`.
