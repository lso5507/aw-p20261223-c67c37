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
