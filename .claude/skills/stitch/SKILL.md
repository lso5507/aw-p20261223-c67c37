---
name: stitch
description: Google Stitch 시안을 만들고 저장하고 앱에 이식하고 픽셀 비교하는 규칙. designer의 모든 모드, 시안을 앱으로 옮기는 제작 에이전트, 시안과 구현을 대조하는 reviewer가 읽는다.
---

# 디자인 시안 (Google Stitch)

## 디자인: Google Stitch MCP

- `mcp__stitch__` 도구가 보이면 사용한다. Stitch 도구는 총괄이 직접 부르지 않고 `designer`에 맡긴다. 승인 전에도 쓸 수 있으므로 4단계에서 주요 화면(3~5개) 시안을 만들고, 결과(화면 이미지·코드·프로젝트 ID)를 `docs/design/`에 저장해 계획에 첨부한다.
- 기본 흐름: `create_project`(이름 `aw-<프로젝트 ID>`) → `generate_screen_from_text`로 화면 생성 → 필요하면 `edit_screens`·`generate_variants` → `get_screen`·`download_file`로 결과 저장. 화면이 여러 개면 `create_design_system`으로 색·타이포를 맞춘다.
- **시안은 그대로 클론한다. 스크린샷을 보고 다시 그리지 않는다.** 원본은 Stitch가 만든 HTML 코드다.
  1. **저장 (4단계)**: 화면마다 `download_file`로 `html_code`와 `screenshot`을 받아 `docs/design/screens/<화면이름>.html`, `.png`로 저장하고, 화면 ID·기기 유형·스크린샷 크기를 `docs/design/screens.md`에 적는다.
  2. **이식 (6단계)**: HTML을 앱 프레임워크로 기계적으로 옮긴다. DOM 구조, class 이름, 인라인 스타일, 문구, `<head>`의 스타일 설정(Tailwind 설정·폰트·CSS 변수)을 그대로 유지한다. 허용되는 변경은 컴포넌트로 나누기, 프레임워크 문법 변환(예: `class` → `className`), 외부 이미지·폰트를 `app/public`에 내려받아 경로 교체뿐이다. 색·간격·크기·배치를 "개선"하지 않는다.
  3. **시각 비교 (6단계 끝, 7단계에서 재확인)**: 시안의 예시 문구·데이터를 그대로 둔 상태에서 Playwright로 스크린샷과 같은 크기의 뷰포트로 화면을 캡처하고, pixelmatch로 시안 스크린샷과 비교한다. 화면마다 **다른 픽셀이 2% 이하**여야 통과다. 결과 수치와 차이 이미지를 `docs/design/diff/`에 남긴다. 통과한 뒤에만 실제 데이터 연결과 동작을 붙인다.
  4. **디자인 변경**: 사용자가 따로 Stitch를 쓰지 말라고 하지 않았다면 언제나(완료 보고 뒤의 수정 요청, 작은 수정 포함) 코드에서 직접 바꾸지 않는다. Stitch `edit_screens`로 시안을 고친 뒤 1~3을 다시 한다. 시안과 다르게 구현할 수밖에 없는 부분(Stitch HTML로 표현되지 않는 동작 등)은 `docs/design/screens.md`에 이유와 함께 기록한다.
  5. **게임 무대**: 게임의 플레이 영역(캔버스 렌더링, 움직임, 효과 연출)은 Stitch HTML로 표현되지 않는 동작에 해당한다. 시안은 무대 바깥 UI(메뉴, HUD, 결과 화면)와 색·글꼴 기준으로 쓰고, 무대 안은 `docs/design/game-spec.md`를 기준으로 구현한다. 픽셀 비교는 무대 영역을 가린(mask) 상태로 한다. 무대를 시안의 카드·알약 레이아웃에 맞추려고 핵심 경험을 줄이지 않는다.
- 시안 프롬프트에 참고 사이트의 브랜드명·로고·고유 디자인 복제를 요청하지 않는다 (CLAUDE.md 5절).
- 도구가 없거나 실패하면 그 사실을 계획에 적고 직접 디자인해 구현한다. 이 때문에 멈추지 않는다.
- **사용자가 Stitch를 쓰지 말라고 하면** `designer`를 호출하지 않고, 그 결정을 `docs/plan.md`(완료 후라면 `state/progress.md`)에 적은 뒤 직접 디자인으로 구현한다. 시안 비교는 건너뛰고, 사용자가 다시 허용하기 전까지 유지한다.
