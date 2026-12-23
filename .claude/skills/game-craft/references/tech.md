# 기술 구조: 엔진, Next.js 통합, 모바일

## 엔진 선택

움직임과 연출이 있는 게임의 무대는 **캔버스 엔진**으로 그린다. React 상태를 매 프레임 바꿔 DOM/SVG를 다시 그리는 구조는 느리고, 트윈·파티클·카메라 같은 연출을 직접 다 만들어야 해서 결국 연출이 빈약해진다.

| 선택 | 언제 | 비고 |
|---|---|---|
| **Phaser (오픈소스판, MIT)** — 기본값 | 대부분의 2D 캐주얼 게임 | 트윈, 파티클, 카메라 흔들림·줌, 사운드, 입력, 씬이 내장. 의존성이 적다 |
| PixiJS (MIT) | 렌더링만 필요하고 나머지를 직접 짤 때 | 트윈·사운드·파티클을 따로 조합해야 함 |
| DOM + CSS/Motion | 카드 뒤집기, 퀴즈처럼 무대 움직임이 적은 게임 | 프레임마다 바뀌는 값은 React 상태가 아닌 ref로 |

- 설치한 버전의 API를 기억에 의존하지 말고 확인한다: `app/node_modules/<엔진>/package.json`의 버전과 타입 정의(`*.d.ts`), 공식 예제. 메이저 버전 사이에 API가 바뀐 부분이 있다.
- Phaser의 별도 상용 제품(이름에 AE 등이 붙은 AI용 엔진)은 라이선스와 과금이 다르다. 오픈소스판 `phaser` npm 패키지만 쓴다.
- GSAP는 무료지만 오픈소스가 아닌 자체 라이선스다. 엔진 내장 트윈이나 Motion(MIT)을 먼저 쓴다.

## Next.js 통합

- 게임 캔버스는 클라이언트 전용이다. `'use client'` 컴포넌트에서 `useEffect` 안에서 엔진을 동적 import하고 게임을 만든다. 언마운트 시 `game.destroy(true)` 등으로 정리한다(개발 모드의 이중 마운트에서 캔버스가 두 개 생기지 않게).
- React는 캔버스를 담는 컨테이너만 소유한다. 메뉴·결과·설정 같은 화면은 React로 만들어도 되지만, 무대 안의 상태는 엔진이 소유한다. 둘 사이는 이벤트(예: `onGameOver(result)`)로만 주고받는다.
- 게임 로직(`step`, `tuning.ts`)은 엔진·React를 import하지 않는 순수 모듈로 둔다. 그래야 Node에서 시뮬레이션할 수 있다(`tuning.md`).

```tsx
'use client';
import { useEffect, useRef } from 'react';

export default function GameCanvas({ onGameOver }: { onGameOver: (r: Result) => void }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let game: { destroy: (removeCanvas: boolean) => void } | undefined;
    let cancelled = false;
    import('@/game/boot').then(({ boot }) => {        // boot 안에서 엔진을 import해 게임을 만든다
      if (!cancelled && host.current) game = boot(host.current, { onGameOver });
    });
    return () => { cancelled = true; game?.destroy(true); };
  }, [onGameOver]);
  return <div ref={host} className="game-host" />;
}
```

## 모바일 화면과 입력

- 세로 모바일을 기준 해상도로 정하고(예: 논리 크기 390×844), 엔진의 스케일 모드로 화면에 맞춘다. 고해상도 화면은 devicePixelRatio를 반영하되 2로 상한을 둔다.
- 높이 `100dvh`, `viewport-fit=cover`, `env(safe-area-inset-*)`로 노치·홈 바 영역을 피한다. HUD를 그 안쪽에 둔다.
- 캔버스에 `touch-action: none`을 걸어 스크롤·확대를 막고, 포인터 이벤트로 마우스·터치를 통합한다. 빠른 드래그는 이전 점과 현재 점을 선분으로 이어 판정한다.
- 프레임 간격(dt)에 상한을 둔다(탭 전환 뒤 큰 dt로 순간이동하지 않게). `visibilitychange`에서 일시정지하고 돌아오면 시간 기준을 다시 잡는다.
- 자주 생기고 사라지는 객체(파티클, 조각)는 풀링한다.
- 가로로 돌리면 "세로로 돌려 주세요" 안내를 띄우거나, 가로에서도 무대가 잘리지 않게 배치한다.
- 데스크톱에서는 무대를 화면 높이에 맞춰 키우고 양옆을 게임 세계 배경으로 채운다. 키보드 조작(Space/Enter/화살표)을 추가한다.

## 그래픽

- 텍스트는 이미지에 굽지 않고 웹폰트로 렌더링한다.
- 무료 그래픽: 절차적 드로잉(엔진 Graphics, SVG), Kenney(CC0) 등 라이선스가 명확한 에셋. 출처와 라이선스를 DESIGN.md에 적는다.
- 팔레트 4~6색, 광원 방향을 하나로 정하고 그림자·하이라이트를 일관되게. 오브젝트에 외곽선 굵기 규칙을 정한다.
- 아이콘 폰트 전체를 싣지 않는다. 필요한 아이콘만 SVG로.
