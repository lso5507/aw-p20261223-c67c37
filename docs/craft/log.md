# 제작 기록

## 구간 0 속도 확인판 (2026-12-24 마무리)
- 끝: 앱(dd506e8), CI·설치 안내(1f1a65b), 점검 보완(버튼 글꼴, 미선택 시 모델 화면 시작, 검사 임시파일 삭제, 안내 문구). 서버 검증: npm test 17/17, Linux 패키지+화면 확인, 실제 E2B e2e(받기·재시작 이어받기·대화·멈추기·진단), 한글 폴더·파일명 smoke, actionlint. 캡처 shots/
- 남음: 태그 `build-stage0-1` push로 CI(I1·I2), 요청자 PC 확인(I3·C3 실제 IME·C7 GPU). Windows·Mac 실행은 미검증
- 다음 구간 1: 시안 이식. 화면은 `app/renderer/src/`, 상태·IPC는 `app/main/controller.js`, 추천 8개 중 2개만 `app/shared/catalog.js`(구간 2에서 추가), 글꼴은 아직 동봉 안 함
- 실행: `app/README.md`. 서버 e2e는 `app/scripts/e2e.mjs` 머리말(Docker llama-server, E2B는 /tmp/lm에 있음)
- 캡처 판단: 방향 유지(구간 0은 토큰 색만, 배치는 시안 이식에서 교체)

## 구간 1 시안 이식 (2026-12-24)
- 끝: `renderer/src/views/`에 S1·S1a·S2·S3(props만 받음)·S4 패널, 글꼴 동봉. 비교 `node scripts/compare-design.mjs`(예시 데이터는 `renderer/src/design/main.jsx`) 최대 0.048% `docs/design/diff/`. npm test 17/17, e2e(실제 E2B 받기·이어받기·대화) 통과, shots/
- 구간 2: 처리기를 넘기면 나타난다. ModelsView `onAddRepo·onImportFile`(AddModelDialog 연결), ChatView `onGrade·grades·conversations·onResults`, ResultsView 연결. 추천 6개 추가, 삭제·전환, 대화·채점 JSON 저장. "평균 속도"는 지금 대화만(누적으로 바꿀 것)
- 내려받기: 4MB씩 모아 쓰고 쓰기 중에도 수신(`main/download.js`). Windows 1.6MB/s 원인은 미확정. CI `bench-download.mjs` 결과의 "받기만/조각마다 쓰기/앱 내려받기"로 가릴 것
- 구간 3: ux-audit 미실행, 창 크기 바꾼 뒤 대화가 맨 아래를 놓치는 것 확인
- 캡처 판단: 시안 방향 유지

## 구간 2 데이터와 핵심 동작 (2026-12-24)
- 끝: 추천 8개(HF API와 해시 대조), 직접 추가(`main/hf.js`), PC 파일·삭제(`main/library.js`), 대화·채점 저장(`main/history.js`, 메인이 상태를 가짐), 결과·저장 파일(`shared/results.js`), 모델 전환 때 서버 경합 수정(`main/llama.js`)
- 검증: npm test 28/28, compare-design 최대 0.048%, 실제 앱 `scripts/e2e.mjs`(E2B + 한글 파일명 Midm + 실제 HF 직접 추가, 열기·생성 강제 실패, 재시작) 통과, shots/
- 구간 3: ux-audit, 끊김·공간 부족·손상·메모리 부족 확인 화면 캡처, P1·M2 재확인, CI(Windows·Mac)는 새 코드로 미실행, Release 제목 "속도 확인판" 정리
- 문구 추가(명세에 없음): "모델이 멈췄습니다."+[다시 열기], 내 모델 목록·지우기 확인 문구. `views/ModelsView.jsx`, `Models.jsx`
- e2e 주의: 빈 데이터 폴더(또는 E2B만 `ln`)로 시작. `E2E_IMPORT=/tmp/lm/midm2-mini.gguf`. 도중에 죽이면 llama 컨테이너가 남을 수 있어 `docker ps` 확인
- 캡처 판단: 방향 유지

## 구간 3 나머지 상태·자체 점검 (2026-12-24)
- 끝: 끊김·공간 부족·손상·메모리 부족·확인 중 화면(`scripts/states.mjs`, C1·M2·P1 포함), 창 크기 변경 뒤 맨 아래 유지, 열린 모델 없이 종료하면 프로세스가 남던 결함 수정(`main/index.js`), 버전 0.2.0·Release 제목, `docs/install.md`
- 검증(서버): npm test 28/28, states 21화면 ux-audit 지적 0, e2e 57화면 지적 2(4초 알림이 목록 위에 뜬 것), 콘솔 오류 0, compare-design 최대 0.048%
- 미실행: Windows·Mac CI(새 코드), 요청자 PC(설치·IME·GPU·저장 창)
- 주의: 검사를 강제로 끊으면 electron·llama 컨테이너가 남는다. `timeout -s KILL` 뒤 `docker ps` 확인. xvfb-run의 종료 코드 1("kill: No such process")은 정리 단계 메시지
- 캡처 판단: 방향 유지

## 개선: 리뷰 이슈 1~5·8 (2026-12-24)
- 내용과 재검증은 `docs/07-review.md` "수정·재검증 기록 1회". 남음: 6번, 5번의 알림, Windows·Mac CI와 강제 종료 확인

## 개선: CI npm test 실패 (2026-12-24, run 51469377212)
- 원인: 다시 답 받기 검사가 저장 전에 임시 폴더를 삭제(ENOTEMPTY), 뒤의 서버 close가 실행되지 않아 멈춤. 앱도 답 생성 중 종료하면 flush가 마지막 저장을 놓쳐 고침
- 검증(Linux): npm test 34/34 15회. Windows·Mac CI는 미실행

## v3 구간 A 파일 첨부 읽기 (2026-12-24)
- 끝: `app/main/tools/`(등록부 index.js, file.js, extract.js, extract-worker.js, budget.js), controller의 attach·detach·setSection(파일 글은 메모리만), 긴 질문(리뷰 6) `send()`가 'long', 패키징 제외, 최소 화면 `views/FileRow.jsx`
- 검증(Linux): npm test 44/44, 패키지 앱의 utilityProcess에서 fixtures 8개 추출, `scripts/e2e-file.mjs`(E2B) 통과·ux-audit 18화면 0, compare-design 최대 0.048%. 2/2 구간(약 4천 토큰) 첫 글자 약 28초(이 서버)
- 구간 B: 도구는 `tools/index.js`에 {id, prepare -> {block, record}} 추가. `send()`는 async(true/false/'long'). 검색 자료를 넣으면 `tools/budget.js` 예산과 파일 있을 때 1,500토큰 상한 적용. 새 대화·파일 첨부 때 검색 끔(W1)
- 구간 C: FileRow·끌어다 놓기·기록 줄은 임시 모양(v4 시안으로 교체, 칩 줄·파일명 가운데 줄임)
- 남음: Windows·Mac CI(태그 안 만듦, `scripts/check-extraction.mjs` 단계 추가됨), 실제 끌어다 놓기·버튼 파일 창은 PC. 파일 창은 검사에서 가짜로 바꿈
- 주의: `npm ci` 뒤에는 `npx install-electron`. HWP fixture를 다시 만들 때만 `--no-save @rhwp/core`

## v4 구간 B 웹 검색·주소 읽기 (2026-12-24)
- 끝: `app/main/tools/web.js`(등록부)·`tools/search/`(direct·tavily·exa·wikipedia·query)·`tools/web/`(guard·fetch·robots·pages·extract 숨은 창·rank), `main/secrets.js`, `shared/search.js`(화면 문구)·`urls.js`, controller의 send/retry(실패는 status 'failed'+problem, 파일 대화는 state.confirm), 안내 문구·install.md
- 검증(Linux): npm test 58/58(`test/web.test.js` 외부 요청 계수), 패키지 앱에서 `check-extraction.mjs`(본문 추출 요청 0), `scripts/e2e-web.mjs` 실제 E2B + DuckDuckGo 1회·위키백과·Exa·주소 읽기(두 번에 나눠 실행), 그때 본 12화면 ux-audit 0(`audit/web.json`), compare-design 통과(results 1.998%는 문구 교체)
- 미검증: Tavily 실제 응답(키 없음, 가짜 응답만), Windows·Mac CI, 검색 막힘·진행 문구·Tavily 키 화면의 실제 모양(캡처 없음)
- 구간 C: `views/SearchDialogs.jsx`·`WebParts.jsx`·`Dialog.jsx`·ChatView 검색 버튼은 임시 모양(v4 시안 T1~T4로 교체, `renderer/src/design/main.jsx`에 새 props 예시 추가, 비교 기준 `*-v4`). 주소 줄은 `UrlLine`, 기록 문구는 `recordLines`
- 구간 D: e2e.mjs·e2e-file.mjs·states.mjs 재실행, 버전 0.3.0
- 캡처 판단: 기능 확인용 배치, 구간 C에서 시안으로 바꿈

## v4 구간 C 도구 화면 시안 이식 (2026-12-24)
- 끝: chat-v4·chat-blocked-v4·search-settings(-exa)-v4·query-confirm-v4 이식(`views/` ChatView·FileRow·WebParts·SearchDialogs·Dialog·icons), 잘림 문구 확정, 기록 줄 순서(검색→파일), 검색 설정이 고르지 않은 라디오에 포커스를 주던 결함 수정, 결과 화면 하단 줄바꿈
- 비교: `node scripts/compare-design.mjs` 9화면 통과(최대 0.192%). 시안 없는 상태는 `--states` 16상태x3폭 ux-audit 0(`audit/v4-states.json`, 차이·방식은 screens.md "v4 이식 결과")
- 검증(Linux): npm test 58/58, `e2e-file.mjs` 18화면 지적 0, `e2e-web.mjs`(E2E_ONLY=local: 위키백과·Exa 각 1회) 12화면 지적 0. 직접 가져오기·주소 읽기 실제 앱 재실행은 안 함
- 구간 D: e2e.mjs·states.mjs 재실행, e2e-web 전체 1회, 버전 0.3.0. 실제 앱에서 E2B가 만든 검색어가 질문 문장 그대로였음(견적 메모) - `tools/search/query.js` 확인
- 캡처 판단: 시안 방향 유지

## v4 구간 D 나머지 상태·자체 점검, 0.3.0 마감 (2026-12-24)
- 고침: 검색어가 질문 문장이 되던 원인은 도구 호출 강제가 모호한 질문에서 128토큰까지 안 끝난 것. `tools/search/query.js`를 일반 생성으로 바꿈(E2B 13문항x2 0.4~1.4초, 실제 앱 "견적 시세 비교"). 아이콘은 시안 캡처와 같은 400·24px 판(compare-design 9화면 최대 0.182%). states.mjs의 0.2.0 고정 문구, 버전 0.3.0, README·install.md
- 검증(Linux): npm test 58/58, e2e.mjs 48화면(지적 1: 4초 알림이 목록 위에 뜬 것), e2e-file 18화면 0, states 21화면 0, e2e-web 전체 27화면 0(직접 가져오기 1회·주소 읽기 1쪽·위키백과·Exa 각 1회, 막힘 없음), --states 16상태, 0.3.0 Linux 패키지에서 check-extraction 통과, build-v0.2.0-2 코드로 만든 기록이 그대로 열림
- CI: `build.yml`은 변경 없음. 읽어 확인한 것: 두 OS 모두 npm test·check-extraction(문서 8개·본문 추출·제외 패키지), Release 제목은 package.json 버전("말동무 0.3.0 시험판"), 안내는 docs/install.md. 태그를 안 만들어 Windows·Mac 실행은 미검증
- 캡처 판단: 시안 방향 유지

### 인수 조건 상태 (리뷰용, 서버 = Linux arm64 CPU)
"충족"은 적힌 검증 범위 안에서다. CI(Windows·Mac)는 v3·v4 코드로 한 번도 안 돌았다.

| ID | 상태 | 근거 | 남은 미검증 |
|---|---|---|---|
| F1 | 충족(서버) | `test/tools.test.js`(HWP·HWPX·PDF·DOCX·XLSX·TXT·MD·CSV·CP949), e2e-file(파일 창은 가짜) | 끌어다 놓기·실제 파일 창(PC), 실제 업무 HWP |
| F2 | 미검증 | Linux 패키지에서 check-extraction 통과(한글 이름 8개, 제외 패키지 0), 네트워크 0은 tools.test | Windows·Mac 패키지(CI) |
| F3 | 충족(서버) | tools.test(형식·스캔·암호·손상·20MB·시간 초과 코드), 문구는 `views/FileRow.jsx`, `shots/file-error-*` | 60초 초과는 짧은 시간의 가짜 프로세스로만. 문구별 화면 캡처는 일부만 |
| F4 | 충족(서버) | tools.test·web.test(예산·구간), e2e-file 2구간 | 파일+검색+이어 묻기를 함께는 가짜 모델로만 |
| F5 | 충족(서버) | tools.test(저장 파일에 글 없음, needsFile), `shots/v4-state-needs-file-*` | 없음 |
| W1 | 충족(서버) | web.test 요청 계수 0 | 없음 |
| W2 | 충족(서버) | web.test, e2e-web 실제 E2B | 다른 모델의 검색어 품질 |
| W3 | 충족(서버) | web.test(확인한 검색어만, 취소 0건), e2e-web(Esc 취소) | 없음 |
| W4 | 부분 | web.test(암호화, history·설정·화면 값에 키 없음. 가짜 safeStorage) | Mac 키체인 창·Windows 저장(PC) |
| W5 | 충족(서버) | web.test, e2e-web(동의 전 버튼 비활성) | 없음 |
| W6 | 충족(서버) | web.test(record·저장), e2e-web 출처 표시 | 없음 |
| W7 | 충족(서버) | web.test(막힘·한도·키·연결·0건, 재시도·전환 0, 멈추기) | 실제 막힘 화면(이번엔 안 막힘) |
| W8 | 충족(서버) | web.test(sourceUrl·도구 없음), e2e-web(출처 클릭은 저장된 주소만) | 답 속 링크·그림 차단은 이번에 따로 재확인하지 않음(리뷰에서 볼 것) |
| W9 | 부분 | 직접·Exa·위키백과 실제 1회 한국어 답과 출처(`shots/search-*`) | Tavily 실제 응답(키 없음), 가정용 회선(PC) |
| W10 | 충족(서버) | web.test(고른 곳만, 재시작 유지) | 없음 |
| W11 | 충족(서버) | web.test, e2e-web 위키백과 주소 1쪽 | [읽지 않기] 0건은 가짜 서버로만 |
| W12 | 부분 | web.test(내부망·재지정·크기·시간) | CI |
| W13 | 충족(서버) | web.test(네이버·robots, User-Agent) | 없음 |
| W14 | 부분 | Linux 패키지 본문 추출 외부 요청 0, web.test EUC-KR, e2e-web 본문 2쪽 | 숨은 창 시간 초과 종료는 검사 없음(코드만), CI |
| V1 | 충족(서버) | compare-design 최대 0.182%, e2e 3폭 ux-audit(지적 1은 위 알림), 옛 문구 grep 0 | 없음 |
| V2 | 충족(서버) | e2e-web(진단에 검색어·주소·파일 글 없음), web.test·tools.test(평균 속도 제외) | 파일 이름이 진단에 없음은 "견적" 낱말로만 확인 |
| V3 | 부분 | 0.2.0 코드로 만든 history.json이 같게 열림, e2e.mjs(C1~C6, R1~R3, M1, M2) | CI, 요청자 PC의 실제 0.2.0 데이터 |
| P1 | 충족(서버) | states(127.0.0.1·401·중복 실행·종료), web.test 요청 계수, 모델 조회·받기는 e2e.mjs | 앱 전체의 외부 접속을 패킷으로 감시하지는 않음. 종료 확인 CI |

## v4 리뷰 1회차 수정 (이슈 9~15, 2026-12-24)
- 9: `session-created`에서 모든 세션의 맞춤법 검사 언어를 비움(macOS 제외). `scripts/check-network.mjs`(Linux 패키지, strace): 고치기 전 원격 connect 8건 → 0건(본문 추출 포함). CI는 `check-extraction.mjs`가 Windows·Mac에서 언어·사전 0을 확인(CI 미실행). 0.2.0 Release에도 같은 설정이 있었음
- 10: 거부한 선택을 답에 `noWeb`으로 저장, 다시 답 받기에 적용. 11: robots 표기 정규화·CR 줄바꿈. 13: 웹 자료 자리(600토큰) 부족은 요청 전에 `long-web` 안내, 자리가 적어도 결과가 "없음"이 되지 않게. 14: IPv6는 2000::/3만. 15: [읽지 않기]는 누른 때의 주소만
- 12: `tools/fence.js`(흉내 낸 구분 표시·대화 표식 치환) + 자료 뒤 되풀이 지시. 실제 E2B "지시를 따름"(9회씩): 평문 지시 0, `</파일>` 0, 겹친 표시 0, `<turn|>` 흉내 6, "시스템:" 사칭 7. 뒤 둘은 남는 한계라 install.md에 적음
- 검증(Linux): npm test 65/65, compare-design 9화면 최대 0.182%·--states 48화면 0, states 21화면 0, e2e-file 0(long-web 화면 추가), e2e-web 27화면 0(직접 1회·주소 1쪽·위키·Exa), e2e(E2E_IMPORT=lfm3) 57화면 지적 1(기존 4초 알림 겹침), check-network·check-extraction 통과. e2e.mjs는 E2E_IMPORT 없이 돌리면 모델 화면에서 멈춤(스크립트 전제, 미수정). xvfb-run은 정리 때 rc=1을 낼 수 있음
- 미검증: Windows·Mac CI
- v4 리뷰 2회차(16·17): 전송 실패 때 [읽지 않기] 복원, `<자료: …>`·`<파일명.txt>` 낱말 보존. npm test 66/66, e2e-file 21화면 지적 0(복원 줄을 뺀 대조군은 실패). e2e-web(외부 요청)은 미실행
