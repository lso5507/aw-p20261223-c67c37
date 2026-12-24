# 구현 가능성 (2026-12-23 확인)

결론: 만들 수 있다. 다만 Mac GPU(Metal), Windows GPU, 설치 경고, 실제 한글 IME, PC 속도는 요청자 PC에서만 확인된다.

## 1. 설치 파일을 0원으로 만들기
- 방법: GitHub 비공개 저장소의 Actions. `windows-latest`(x64), `macos-15`(arm64, M1 3코어·7GB)에서 electron-builder로 각각 빌드.
- 무료 분량은 분 단위가 아니라 **금액**: GitHub Free 월 $12, Pro $18. 분당 단가 Linux $0.006, Windows $0.010, macOS $0.062(분은 올림). 예전의 "x2/x10 가중치" 표는 현재 문서에 없다.
  - 출처: https://docs.github.com/en/billing/concepts/product-billing/github-actions , https://docs.github.com/en/billing/reference/actions-runner-pricing
- 추정: 1회(Win 10분 + Mac 8분) 약 $0.6 → 월 약 20회. 결제 수단이 없으면 초과 시 과금 없이 차단된다(문서). 결제 수단 등록 여부, 이 계정의 요금제와 이번 달 사용량은 **확인 불가**(토큰 권한 없음).
- 절약: 평소 검사는 이 서버에서, Mac 작업은 수동 실행(workflow_dispatch)만. 산출물은 아티팩트(Free 500MB) 대신 Release에 올린다.
- 이 서버에서 직접 빌드: Linux arm64라 dmg 생성·ad-hoc 서명을 할 수 없어 채택하지 않는다.

## 2. 전달
- 비공개 저장소 Release. 파일당 2GiB 미만, 총량·전송량 제한 없음(https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases).
- **받는 사람에게 저장소 접근 권한이 있는 GitHub 계정이 필요하다.** 요청자가 저장소 소유 계정(lso5507)과 같은지 모른다. 승인 요청에서 물어야 한다. 계정이 없으면 다른 전달 경로가 필요하며 공개 범위 결정이 바뀐다.
- 설치 파일 크기 약 130~180MB(추정, 모델 제외). Discord 첨부는 어렵다.

## 3. 무서명 실행 절차 (안내 문서로 동봉)
- Mac: 완전 무서명은 Apple Silicon에서 실행되지 않으므로 **ad-hoc 서명**(electron-builder `identity: "-"`, hardened runtime 끔). dmg에서 응용 프로그램으로 복사 → 실행(차단) → 시스템 설정 > 개인정보 보호 및 보안 > "그래도 열기". "손상되었습니다"가 뜨거나 내부 llama-server가 막히면 터미널 `xattr -dr com.apple.quarantine /Applications/<앱>.app`. 출처: https://support.apple.com/en-us/102445 . 실기기 화면은 미검증.
- Windows: SmartScreen "추가 정보 → 실행". **스마트 앱 컨트롤이 켜져 있으면 개별 예외가 없다**(끄거나 서명 필요). https://support.microsoft.com/en-us/topic/what-is-smart-app-control-285ea03d-fa88-4d56-882e-6698afdb7003 , [E87]. 가장 큰 배포 위험이며 요청 전에 알려야 한다.

## 4. llama-server
- 입수: llama.cpp 공식 Release, MIT(LICENSE 동봉). **태그와 SHA-256 고정**(검증한 태그 b13656).
  - `llama-b13656-bin-win-vulkan-x64.zip` 31MB (Vulkan + CPU 백엔드 DLL 포함, `libomp.dll` 동봉)
  - `llama-b13656-bin-macos-arm64.tar.gz` 17MB (Metal, 최소 macOS 13.3, 서명 있음)
- 최소 OS: Mac 13.3(Apple Silicon), Windows 10/11 x64.
- Windows 파일은 `MSVCP140/VCRUNTIME140(_1).dll`을 요구하는데 zip에 없다. 빌드 때 VC++ 재배포 DLL을 실행 파일 옆에 넣는다(재배포 허용 파일).
- GPU: Win은 Vulkan → 실패하면 `--device none`으로 CPU 재시작, 화면에도 "GPU 사용" 끄기. Mac은 Metal 기본, 같은 대체 경로. CUDA(약 650MB)는 넣지 않는다. 실제 사용한 장치는 로그에서 읽어 진단 정보에 넣는다.
- 실행 옵션: `--host 127.0.0.1 --port <임의> --api-key <실행마다 난수> -c 8192 -np 1 --jinja --reasoning off --no-webui`. 앱 종료 시 자식 프로세스 종료, 앱 중복 실행 금지. 호출은 Electron 메인 프로세스에서만.

## 5. 모델 (설치 파일에 넣지 않음)
추천 목록은 앱 안의 고정 데이터(`catalog.json`). 2026-12-23에 Hugging Face API(`/api/models/<저장소>`, `/tree/<revision>`)로 8개 모두 게이트 없음·라이선스 태그·파일명·바이트·SHA-256(LFS oid)을 확인했다. E2B, Qwen3.5 4B·9B, Midm Mini는 이 서버에 받아 둔 파일의 해시도 일치한다. mmproj는 받지 않는다. 2B·26B는 받거나 실행해 보지 않았다.

| 키 | 저장소 | revision | 파일 | 바이트 | SHA-256 |
|---|---|---|---|---|---|
| gemma4-e2b | google/gemma-4-E2B-it-qat-q4_0-gguf | 675cff42a74c774d6cb76f76d8eacb49b48c9b93 | gemma-4-E2B_q4_0-it.gguf | 3349516256 | fa401b55b07ee70a54c6dae3903c783a6e65064312529ea57175cb5f8dec6634 |
| gemma4-e4b | google/gemma-4-E4B-it-qat-q4_0-gguf | 4b4a2c1d584be7264f87aac328a1bc739ce81b6c | gemma-4-E4B_q4_0-it.gguf | 5154941280 | 676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee |
| gemma4-12b | google/gemma-4-12B-it-qat-q4_0-gguf | 29d097773436b69ff9feafd636ab4cf873786537 | gemma-4-12b-it-qat-q4_0.gguf | 6975879296 | 93567e57a8fe10b23569b9d9ec38cd005deedf71e29477c421a4b83f418a538b |
| gemma4-26b | google/gemma-4-26B-A4B-it-qat-q4_0-gguf | d1c082be9cf3c8a514acf63b8761f4b41935842e | gemma-4-26B_q4_0-it.gguf | 14439363584 | 3eca3b8f6d7baf218a7dd6bba5fb59a56ee25fe2d567b6f5f589b4f697eca51d |
| qwen35-2b | unsloth/Qwen3.5-2B-GGUF | f6d5376be1edb4d416d56da11e5397a961aca8ae | Qwen3.5-2B-Q4_K_M.gguf | 1280835840 | aaf42c8b7c3cab2bf3d69c355048d4a0ee9973d48f16c731c0520ee914699223 |
| qwen35-4b | unsloth/Qwen3.5-4B-GGUF | e87f176479d0855a907a41277aca2f8ee7a09523 | Qwen3.5-4B-Q4_K_M.gguf | 2740937888 | 00fe7986ff5f6b463e62455821146049db6f9313603938a70800d1fb69ef11a4 |
| qwen35-9b | unsloth/Qwen3.5-9B-GGUF | 3885219b6810b007914f3a7950a8d1b469d598a5 | Qwen3.5-9B-Q4_K_M.gguf | 5680522464 | 03b74727a860a56338e042c4420bb3f04b2fec5734175f4cb9fa853daf52b7e8 |
| midm2-mini | mykor/Midm-2.0-Mini-Instruct-gguf | 152690816d5f03763fa32869c651c99a6d7c300f | Midm-2.0-Mini-Instruct-Q4_K_M.gguf | 1426272640 | 7a945a20ceae202ab7a96d461fa9c3710e62deaffd6654c2106ab5e813fd8225 |

제외: Kanana-2(제3자 기기 탑재 조건 [E8]), EXAONE 4.0 1.2B(비상업 [E10]), LFM3(매출 조건 [E21]). Qwen·Midm의 GGUF는 원 개발사가 아닌 제3자 변환본이다.

**내려받기**: HTTP Range 이어받기, `.part` → 크기·해시 확인 → 이름 변경, 시작 전 여유 공간 확인. 저장은 `userData/models/<키 또는 저장소 해시>/`.

**Hugging Face 직접 추가**: `owner/repo` 또는 huggingface.co 주소만 받는다. `/api/models/{repo}`로 revision(sha)과 `gated`를 읽고 `/tree/{sha}?recursive=true`(페이지는 `Link` 헤더)에서 `.gguf`의 `size`와 `lfs.oid`를 쓴다. 파일은 `/resolve/{sha}/{path}`. 게이트·비공개, `mmproj`, 분할 파일(`-00001-of-`)은 이번에 지원하지 않는다. 토큰 입력 없음. 파일명은 저장 전에 경로 문자를 제거한다. 해시가 없는 파일은 받지 않는다.

**PC 파일 불러오기**: 앞 4바이트 `GGUF` 확인, 복사하지 않고 경로만 기록. 해시 확인 대상이 아니며 삭제는 목록에서만 뺀다.

**동작 범위**: 직접 추가·불러온 모델은 고정한 llama.cpp b13656이 지원하는 구조이고 채팅 틀이 들어 있어야 대화가 된다. 보증하지 않으며, 열기 실패는 안내와 진단 정보로 처리한다. `--reasoning off`가 모든 모델의 생각 모드를 끄는지는 확인하지 않았으므로 생각 내용은 답에 표시하지 않는다.

**필요 메모리**: 추천 목록은 DESIGN.md 9절의 추정 권장/최소. 직접 추가 모델은 `파일 크기×1.2+1GB`가 RAM을 넘으면 "메모리 부족할 수 있음"만 표시한다(추정). RAM은 GB로 반올림한다.

## 6. 한글 경로와 IME
- 경로: `--model`에 전체 경로를 넘기지 않고 **cwd=모델 폴더 + 상대 파일명**으로 실행한다. 추천 목록은 파일명이 영문이다. 불러온 파일은 이름이 한글일 수 있어 Windows CI에서 한글 파일명을 따로 확인하고, 실패하면 앱 폴더에 영문 이름 하드링크(같은 드라이브만)를 만들어 연다. 실행 파일 위치에 한글이 있는 경우(설치 경로)는 Windows CI에서 한글 폴더로 복사해 확인한다.
- IME: `keydown` Enter에서 `isComposing` 또는 `keyCode===229`면 무시, 빈 문자열 전송 금지, Shift+Enter 줄바꿈. 자동 검사는 조합 이벤트 모사까지만. 실제 IME는 요청자 확인(Mac에서 마지막 글자가 남거나 두 번 보내지는지 점검 항목).

## 7. 자동 검사 범위
| 위치 | 가능 | 불가 |
|---|---|---|
| 이 서버(Linux arm64) | 단위 검사(내려받기 이어받기·해시, 스트림 해석, IME 판정, 채점 집계), xvfb에서 Electron 화면·캡처, 실제 llama-server + 실제 E2B 대화 | Windows/Mac 빌드·실행, GPU |
| Actions Windows | 빌드, 패키지 안의 llama-server 기동, 한글 폴더에서 E2B 내려받아 한글 응답 확인(CPU) | GPU(러너에 없음), SmartScreen, 실제 IME |
| Actions Mac | 빌드, ad-hoc 서명 확인, 기동·한글 응답(CPU, `--device none`) | Metal(가상 머신이라 신뢰할 수 없음), Gatekeeper 화면, 실제 IME |

CI 판정: HTTP 200 + 답에 한글 음절 포함 + 다른 문자 섞임 없음 수준. 품질 판정이 아니다. Actions에서의 실행은 아직 해 보지 않았다.

이 서버에서 확인한 것: 공식 b13656 ubuntu-arm64 파일(ubuntu:24.04 컨테이너) + E2B를 **한글 폴더·파일 경로**로 열어 `--api-key`(키 없으면 401), `--reasoning off`, 스트리밍 한글 응답, 마지막 청크의 `timings`(속도 표시에 사용) 동작. Linux 결과이며 Windows 한글 경로의 증거는 아니다. 이 서버의 OS(glibc 2.28)에서는 공식 파일이 직접 실행되지 않아 컨테이너를 쓴다.

## 8. 구성
Electron(작성 시점 npm 45.8.2) + electron-builder(26.18.0), 화면은 React + Vite. `contextIsolation`, 원격 콘텐츠 없음, 답의 마크다운은 HTML을 허용하지 않고 렌더링. 대화·채점은 `userData`의 JSON. 저장소: `app/`(`main/` 프로세스·내려받기·llama 관리, `renderer/`, `scripts/fetch-llama`). 고도화를 위해 모델 호출은 한 모듈에 둔다.
인프라: DB 불필요, AI 키 불필요(로컬), PG 불필요, 디자인 필요. 서버 모드 작업 없음.

## 9. 제작 구간 (작은 실행본 먼저)
| 구간 | 내용 | 끝 기준 |
|---|---|---|
| **0 속도 확인판 (먼저 보냄)** | 골격, llama 동봉, 추천 목록(단순 화면)에서 골라 받기(이어받기), 최소 대화창(토큰 색만), IME, 첫 글자·속도 표시, 진단 정보 복사, 두 OS CI 빌드+응답 검사, 설치 안내 | Release에 설치 파일 2개. 요청자가 설치 성공 여부, 속도, Enter 동작을 알려 줌 |
| 1 시안 이식 | S1·S1a·S2·S3 이식 → 시각 비교 | 화면당 차이 2% 이하 |
| 2 데이터와 핵심 동작 | HF 직접 추가, 파일 불러오기, 모델 전환·삭제, 채점, 대화 저장, 결과·파일 저장 | 인수 조건 |
| 3 나머지 상태·점검 | 8절의 오류·빈 상태, 720/1024/1440 점검, 최종 빌드 | 캡처·audit |

구간 0은 시안 이식보다 먼저다(가장 위험한 가정 "내 PC에서 속도·실행"을 먼저 확인). 요청자 답을 기다리는 동안 1~3은 계속한다.

## 10. 위험
1. 요청자 PC에서 실행 차단(스마트 앱 컨트롤, Gatekeeper) 2. 속도 부족 3. 내장 그래픽 Vulkan 오동작(CPU 대체) 4. CI 분량 소진 5. 요청자의 저장소 접근 불가. 6. 직접 추가 모델이 열리지 않거나 답이 깨짐(보증하지 않음을 표시). 7. 제3자 변환본 저장소가 지워지면 해당 추천 모델을 받을 수 없음.

## v3 도구 기능 (2026-12-24, 설계·확인. 계획 v3 승인 전)

결론: 만들 수 있다. 조사 근거는 `docs/research/tools_research.md`(E113~E165). 2026-12-24 답글에 따라 검색 제공자 선택(기본 직접 가져오기)과 주소 읽기를 반영했다. 아래 "확인"은 이 Linux arm64 서버에서 본 것뿐이다.

### v3-1. 모듈 구조
```
main/tools/index.js      도구 등록부: {id, prepare(입력, 신호) -> {blocks, sources, record}}
main/tools/file.js       파일 검사, 추출 프로세스 호출, 구간 나누기
main/tools/extract-worker.js  utilityProcess에서 kordoc·iconv-lite 실행
main/tools/search/       index.js(선택한 제공자로 1회 검색), direct.js(DuckDuckGo), tavily.js, exa.js, wikipedia.js, query.js(검색어 생성)
main/tools/web/          fetch.js(안전한 가져오기), guard.js(주소·IP 검사), robots.js, decode.js, extract.js(샌드박스 숨은 창), rank.js(문단 고르기)
main/tools/budget.js     토큰 예산(llama-server /tokenize)
main/secrets.js          safeStorage
```
- 흐름: 도구 `prepare`로 자료를 모은 뒤 **도구 정의 없이** 답을 생성한다. 도구를 더 붙일 때는 등록부에 하나를 추가한다. 모델에게 파일·주소를 여는 도구는 없고, 모델이 만든 주소와 본문 속 링크는 열지 않는다.
- 검색어: 도구 없는 일반 생성 한 줄, `max_tokens` 64, 시간 제한 30초. 비었거나 잘리면 질문 첫 200자. 문맥으로는 이용자 질문 최근 3개만 주고 파일 글과 이전 답은 주지 않는다. 구간 D 비교에서 도구 필수 호출은 모호한 질문("이 견적이 …")에서 128토큰까지 끝나지 않아(E2B, 약 9초) 질문 문장이 그대로 쓰였고, 일반 생성은 13문항 2회 모두 0.4~1.4초에 낱말로 답했다.
- 제공자(이용자가 선택, 저장해 둠):

| 제공자 | 키·동의 | 앱이 하는 일 | 약점 |
|---|---|---|---|
| 직접 가져오기 (기본) | 키 없음. 처음 켤 때 안내 확인 1회 | DuckDuckGo HTML 1회 → 발췌 5건 + 열 수 있는 상위 2쪽의 관련 문단 | 막힐 수 있음, 허락 문구 없음·표시 금지 조항 [E149][E151], 화면 구조가 바뀌면 깨짐 |
| Tavily | 이용자 키 | API 1회, 발췌만 | 가입 필요 |
| Exa | 키 없음, 안내 동의 | MCP 1회, 발췌만 | 약관 불명, 429 |
| 위키백과 | 키 없음 | 한국어 위키백과 API, 발췌만 | 상식·인물·사건에만 맞음 [E157] |

- 막힘(200이 아님, 결과 0건, 확인 화면): 멈추고 알린다. 자동 재시도, 제공자 자동 전환, 브라우저 흉내, 봇 확인 통과는 넣지 않는다. 검색은 질문당 1회, 직접 가져오기는 검색 간격 최소 약 5초(추정). 화면 구조가 바뀌어 해석이 0건이 된 것과 차단은 구분하기 어려워 같은 안내를 쓴다.
- 앱 이름과 판을 밝힌 User-Agent를 쓴다(이름 미정). 위키미디어 정책은 연락처도 요구한다 [E157]. 요청자 개인 정보는 넣지 않으며, 무엇을 적을지 정해야 한다.
- **본문 읽기**(직접 가져오기와 주소 읽기): 네이버 주소는 열지 않고(재지정 결과 포함) 발췌·링크만 쓴다 [E152][E153]. 다른 곳은 robots.txt를 확인해 금지면 열지 않는다. 403·시간 초과·약 300자 미만이면 버리고 다음 결과로 간다(질문당 열어 보는 시도는 최대 4쪽, 추정). 자바스크립트가 필요한 페이지는 읽지 못한다 [E159].
- **추출**: `@mozilla/readability`(Apache-2.0)를 네트워크를 전부 막은 별도 세션의 샌드박스 숨은 창에서 `DOMParser` 결과에 적용한다. 원격 주소를 창에 띄우지 않고 글만 넘긴다. 몇 초 넘으면 창을 끝낸다. 인코딩은 헤더 → meta → UTF-8(엄격) → cp949 [E161]. 문단은 약 300자 묶음으로 질문과 두 글자 겹침 점수를 매겨 고르고 원래 순서로 잇는다. 폭 없는 글자는 지운다.
- **안전(SSRF)**: http·https의 80·443만, 계정 든 주소 거절, `ipaddr.js`로 공인 unicast만. Node `https.request`의 `lookup`에서 **접속 순간의 DNS 결과**를 검사하고 재지정마다 다시 검사, 최대 4회 [E162]. 압축 해제 뒤 2MB, 8초, `text/html`·`text/plain`만. 쿠키·Referer를 보내지 않는다. Electron `net.fetch`는 쓰지 않으므로 **시스템 프록시가 필수인 회사 PC에서는 실패할 수 있다**.
- **주소 붙여 읽기**: 질문에 http(s) 주소가 있으면 보내기 전에 입력창 위에 "이 주소의 페이지를 읽습니다" 줄을 보이고 [읽지 않기]를 둔다. 검색 켬/끔과 무관하다. 질문당 최대 2개, 이용자가 입력한 질문에서만 찾는다(파일 글·답·가져온 본문의 주소는 제외). 주소를 읽는 질문은 검색하지 않는다. 읽기에도 위 규칙(네이버, robots, SSRF, 크기)이 같다. 숨은 글 제거는 일부만 되므로 방어는 "도구 없음" 구조에 둔다 [E163].
- 끄기: 검색 함수가 메인 프로세스의 대화별 켬 상태를 직접 확인하고, 꺼져 있으면 검색 요청을 만들지 않는다 [E127]. 직접 가져오기 안내를 확인하기 전, Exa 동의 전에도 만들지 않는다.
- 끌어다 놓기: preload가 `webUtils.getPathForFile`로 경로를 얻어 바로 메인에 넘긴다. 화면 코드에는 경로를 주지 않는다. 버튼 선택은 메인의 열기 창.
- 화면 CSP `connect-src 'none'`은 그대로다.

### v3-2. 문맥 8,192 안의 길이 제한
| 항목 | 토큰 상한 |
|---|---|
| 답 생성(`max_tokens`, 자료가 있을 때) | 1,536 |
| 파일 구간 1개 | 4,000 (한국어 약 6,000~7,000자, 추정) |
| 검색 자료 | 발췌 최대 900 + 본문 2쪽 × 900 = 2,700. 파일이 함께 있으면 1,500(발췌 600 + 본문 1쪽 900). Tavily·Exa·위키백과는 발췌만 |
| 붙인 주소의 본문 | 1개면 2,700(파일이 있으면 1,500), 2개면 나눔 |
| 지시문·질문·앞 대화 | 나머지(최소 약 900) |
- 글자 수가 아니라 `/tokenize`로 잰다. 파일은 문단 경계에서 구간으로 나누고 이용자가 구간 1개를 고른다(기본 1번). 검색 결과는 건마다 같은 몫으로 자른다.
- 파일 글은 앞 대화 자르기의 대상이 아니어야 한다. 지금 `streamChat`은 가장 오래된 차례부터 버리므로, 파일 글은 맨 앞 고정 자리(지시문 뒤)에 따로 넣는다. 고정 자리에 두면 llama-server의 앞부분 재사용으로 이어 묻기가 빨라질 것으로 본다(미시험).
- 검색 자료와 읽은 본문은 그 차례에만 넣고 다음 차례에는 답과 출처만 남긴다. 이어 묻기에서 그 페이지를 다시 보려면 주소를 다시 붙인다.
- 질문 하나가 예산을 넘으면 보내기 전에 알린다(리뷰 이슈 6 함께 해결).
- **느림**: 이 서버 CPU의 입력 처리는 초당 약 50토큰(301토큰 6초)이었다. 4,000토큰이면 첫 글자까지 약 80초다. 본문까지 넣은 답은 발췌만일 때의 약 1.4~4배 걸렸다(E2B 13~49초, E4B 34~101초) [E164]. 요청자 PC 값은 모른다. 진행 문구·경과 초와 [답 멈추기]가 필수다. "빠르게/자세히" 전환은 이번에 넣지 않는다.

### v3-3. 저장
- API 키: `safeStorage`로 암호화해 `userData/secrets.json`. 화면에는 "저장됨"만 보낸다. 진단 정보·로그·결과 파일에 넣지 않는다. 암호화를 쓸 수 없으면 저장하지 않고 이번 실행에만 쓴다.
- 파일 글: **메모리에만 둔다.** `history.json`에는 파일 이름, 구간, "파일을 쓴 대화" 표시만 남긴다. 앱에 대화 삭제가 없어 저장하면 지울 길이 없기 때문이다. 다시 켜면 "다시 붙여 주세요".
- 검색·주소 읽기: 답마다 실행 기록(제공자, 실제 보낸 검색어, 넣은 자료의 제목·주소, 본문/발췌 구분)을 저장한다. 가져온 본문은 저장하지 않는다. "검색함"·"읽음" 표시는 이 기록으로만 한다 [E138].
- 파일·검색·주소 읽기를 쓴 답은 평균 속도에서 뺀다(모델 비교가 흐려진다). 채점은 그대로 센다.

### v3-4. 의존성과 패키징 (확인)
- `kordoc@4.26.10`, `iconv-lite@0.7.3`, `@mozilla/readability@0.6.0`(192KB), `ipaddr.js`(MIT, 64KB)를 `dependencies`에 판 고정. 지금 앱 패키지에는 node_modules가 없다. linkedom은 취약점 때문에 쓰지 않는다 [E160].
- 선택 의존성 포함 408MB(onnxruntime 294MB), 제외 78MB. `.map`·`.d.ts`까지 빼면 약 37MB, xz 압축 약 5.7MB. 설치 파일 증가는 6~10MB로 추정.
- `npm ci --omit=optional`은 쓸 수 없다(vite 계열의 OS별 바이너리도 선택 의존성). electron-builder `files`에서 `onnxruntime-node`, `onnxruntime-common`, `sharp`, `@img`, `zxing-wasm`, `@hyzyla`, `@huggingface`, `*.map`을 제외한다. 제외 뒤 패키지 안 추출 검사가 필요하다(전이 의존성 누락 확인).
- **묶지(bundle) 않는다.** esbuild로 묶으면 DOCX·XLSX·HWP·HWPX는 되지만 PDF가 `FILE_NOT_FOUND`로 실패했다.
- 묶지 않고 선택 의존성 없이 Electron 45의 Node로 실행: DOCX, XLSX, HWPX, HWP 2개, 글 있는 PDF(9,861자), 글 없는 PDF(이미지 판정), 깨진 HWP(오류)가 예상대로였다. utilityProcess와 asar 안에서의 실행은 미확인.
- 환경 변수 `KORDOC_OFFLINE=1`, `KORDOC_NO_HANCOM=1` 필수 [E145]. NOTICE·THIRD_PARTY 동봉.
- 파일 제한: 20MB, 추출 60초, 넘으면 프로세스 종료. 형식은 HWP·HWPX·PDF·DOCX·XLSX·TXT·MD·CSV. PPTX·XLS·이미지·스캔·암호 문서는 제외(이유를 문구로 알림).

### v3-5. 외부 접속 목록
| 주소 | 언제 | 나가는 것 |
|---|---|---|
| huggingface.co (및 파일 서버) | 모델 찾기·받기(기존) | 저장소 이름, IP |
| html.duckduckgo.com | 검색 켠 질문, 직접 가져오기 | 검색어, IP |
| 검색 결과의 사이트(robots.txt 포함) | 직접 가져오기의 본문 읽기 | IP, 연 주소, 앱 이름 |
| 이용자가 붙인 주소(재지정 포함) | 주소 읽기 | IP, 연 주소, 앱 이름 |
| api.tavily.com | 검색 켠 질문, Tavily | 검색어, 이용자 키, IP |
| mcp.exa.ai | 검색 켠 질문, Exa 동의 | 검색어, IP |
| ko.wikipedia.org | 검색 켠 질문, 위키백과 | 검색어, IP |
| 이용자 기본 브라우저 | 출처 주소를 누름 | 저장된 http·https 출처만 `openExternal` |

- Exa 무키는 MCP 방식(초기화 후 `tools/call`)이고 응답이 글 덩어리(`Title:/URL:`)라 형식이 바뀌면 깨진다. 약관 불명, 429 가능, IPv4 전용, EU 차단 [E123][E125]. 실패하면 다른 검색 도구를 고르라고 안내한다.
- Tavily는 키가 없어 응답·한국어 품질을 시험하지 못했다. 문서 형식대로 만들고 가짜 서버로 검사한다. **실제 키 확인은 요청자 몫**.

### v3-6. 두 OS 위험
- Mac: ad-hoc 서명 앱의 `safeStorage`는 키체인 접근 확인 창이 뜨거나 새 버전마다 다시 뜰 수 있다(추정, 실기기 미확인). 검색 키를 쓸 때만 호출해 검색을 안 쓰는 이용자에게는 뜨지 않게 한다.
- Windows: 한글 파일명·경로의 추출, 백신의 utilityProcess 간섭, 시스템 프록시. kordoc의 PowerShell 경로는 환경 변수로 끄며 Windows에서 확인한 적이 없다.
- 직접 가져오기: 가정용 회선에서 얼마나 자주 막히는지, Electron 45·Windows·Mac·프록시·VPN에서의 동작은 확인하지 않았다. 조사 시험은 이 서버에서 Node와 Playwright Chromium으로 한 것이다 [E149][E160]. 날씨처럼 자바스크립트 페이지가 답인 질문에 약하다.
- 공통: 모델이 검색 결과를 틀리게 옮길 수 있다. 숨은 지시는 도구가 없어 실행되지 않지만 답의 내용은 흔들 수 있다. kordoc은 신생·1인 프로젝트로 보인다 [E143].

### v3-7. CI에서 검증 가능한 것
- 가능: 두 OS의 `npm test`(예산·구간·검색 끔·키 비노출·제공자 응답 해석·cp949·내부망 차단·차단 응답·네이버 제외), 패키지한 앱이 한글 이름 HWPX·PDF·DOCX·XLSX·TXT를 추출, 저장한 HTML의 본문 추출(숨은 창), 제외 패키지 부재와 설치 파일 크기.
- 불가: 실제 검색(키·외부 상태, CI에서 DuckDuckGo를 부르지 않는다), 끌어다 놓기 실물, Mac 키체인 창, 요청자 PC 속도.

### v3-8. 구간과 예상 시간 (제작 에이전트 작업, 추정)
| 구간 | 내용 | 시간 |
|---|---|---|
| A 파일 | 추출 프로세스, 패키징 제외 설정, 예산, 단위·패키지 검사 | 30~50분 |
| B 검색·주소 읽기 | 검색어 생성, 제공자 4개, 안전한 가져오기, 본문 추출, 키 저장, 끔 차단, 단위 검사, E2B 확인 | 45~75분 |
| C 화면 | v4 시안 T1~T4 이식과 안내 문구 3화면 교체(designer 비교 별도), 상태 연결 | 40~60분 |
| D 점검 | e2e·states·ux-audit, 안내 문구·설치 문서, 버전 0.3.0 | 30~50분 |

합계 약 3~4시간(designer·reviewer·CI 대기 제외). CI: 지난 누적 약 380분/2000(추정). v3는 태그 3회(구간 A 뒤 패키징 확인, 최종, 수정 1회) × 약 135분 = 약 400분 추가, 누적 약 780분(추정. 실제 과금 방식과 잔량은 확인 불가).
