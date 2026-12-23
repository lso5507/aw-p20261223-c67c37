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
