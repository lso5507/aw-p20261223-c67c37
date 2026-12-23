# 제작 기록

## 구간 0 속도 확인판 (2026-12-24 마무리)
- 끝: 앱(dd506e8), CI·설치 안내(1f1a65b), 점검 보완(버튼 글꼴, 미선택 시 모델 화면 시작, 검사 임시파일 삭제, 안내 문구). 서버 검증: npm test 17/17, Linux 패키지+화면 확인, 실제 E2B e2e(받기·재시작 이어받기·대화·멈추기·진단), 한글 폴더·파일명 smoke, actionlint. 캡처 shots/
- 남음: 태그 `build-stage0-1` push로 CI(I1·I2), 요청자 PC 확인(I3·C3 실제 IME·C7 GPU). Windows·Mac 실행은 미검증
- 다음 구간 1: 시안 이식. 화면은 `app/renderer/src/`, 상태·IPC는 `app/main/controller.js`, 추천 8개 중 2개만 `app/shared/catalog.js`(구간 2에서 추가), 글꼴은 아직 동봉 안 함
- 실행: `app/README.md`. 서버 e2e는 `app/scripts/e2e.mjs` 머리말(Docker llama-server, E2B는 /tmp/lm에 있음)
- 캡처 판단: 방향 유지(구간 0은 토큰 색만, 배치는 시안 이식에서 교체)
