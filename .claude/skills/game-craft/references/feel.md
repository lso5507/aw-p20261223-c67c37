# 손맛(juice) 기법과 시작 수치

수치는 출발점이다. 모두 `tuning.ts`의 `JUICE` 객체 한 곳에 모으고, 전체 배율(0~1.5) 하나로 강약을 조절할 수 있게 만든다. 과한지 부족한지는 녹화 프레임을 보고 정한다.

## 원칙

- **즉시 반응**: 입력과 같은 프레임에 무언가 움직이고, 소리·시각 반응은 100ms 안에 시작한다. 그보다 늦으면 원인과 결과가 하나로 느껴지지 않는다. (Steve Swink, *Game Feel*)
- **같은 규칙, 다른 느낌**: 규칙을 하나도 바꾸지 않고 트윈·스쿼시·파티클·흔들림·소리를 한 겹씩 더하는 것만으로 게임의 체감이 완전히 달라진다. (Martin Jonasson & Petri Purho, "Juice it or lose it", https://www.youtube.com/watch?v=Fy0aCDmgnxg)
- **과장과 흔적**: 큰 반응, 짧은 정지, 카메라 반동, 화면에 남는 결과물(잔해, 조각, 자국)이 행동에 무게를 준다. (Jan Willem Nijman, "The Art of Screenshake")
- **겹 쌓기**: 핵심 순간마다 최소 4겹(움직임, 파티클, 소리, 카메라). 결정적인 순간에는 히트스톱을 더한다.

## 기법별 시작 수치

| 기법 | 방법 | 시작값 |
|---|---|---|
| 보간 | 목표값으로 매 프레임 일정 비율 접근, 또는 엔진 트윈 | 비율 0.1~0.2/프레임 |
| 등장 | ease-out + 약간의 overshoot(back/elastic), 미세 회전, 요소별 지연 | 200~350ms, 지연 30~60ms 간격 |
| 스쿼시·스트레치 | 부딪히는 순간 가로·세로 반대로 찌그러뜨린 뒤 탄성 복귀 | 1.25×0.75로 60ms → 200ms 복귀 |
| 히트스톱 | 결정적 순간 게임 시간을 잠깐 멈춤(입력은 막지 않음) | 50~100ms, 일반 성공은 0~30ms |
| 화면 흔들림 | trauma(0~1)를 사건마다 더하고 시간에 따라 선형 감소, 실제 흔들림 = trauma². 랜덤 대신 노이즈, 평행이동+작은 회전 | 작은 사건 +0.2, 큰 사건 +0.5, 최대 이동 8~12px, 회전 2° 이하 |
| 카메라 킥·줌 | 행동 방향으로 짧게 밀었다 복귀, 큰 성공에 살짝 줌인 | 4~8px, 줌 1.03~1.06, 150ms |
| 파티클 | 순간 성격에 맞는 모양·색, 크기·속도 랜덤 폭, 중력·감속 | 8~24개, 수명 300~700ms |
| 번쩍임 | 맞은 대상만 흰색으로 한 프레임~수 프레임 | 40~80ms |
| 숫자 팝업 | 행동 지점에서 떠오르며 커졌다 사라짐 | 600~900ms |
| 흔적 | 결과물이 화면에 남아 쌓임 | 화면에 남길 최대 개수를 정해 오래된 것부터 서서히 사라짐 |
| 대기 동작 | 멈춰 있는 대상도 살짝 숨쉬기 | 스케일 2~3%, 1.5~2.5초 주기 |

흔들림 수식(Squirrel Eiserloh, GDC 2016 "Juicing Your Cameras With Math", http://www.mathforgameprogrammers.com/gdc2016/GDC2016_Eiserloh_Squirrel_JuicingYourCameras.pdf):

```ts
trauma = Math.min(1, trauma + amount);          // 사건 발생 시
trauma = Math.max(0, trauma - decayPerSec * dt); // 매 프레임
const shake = trauma * trauma;
offsetX = maxOffset * shake * noise(seed, t);    // noise는 -1~1의 부드러운 노이즈
offsetY = maxOffset * shake * noise(seed + 1, t);
angle   = maxAngle  * shake * noise(seed + 2, t);
```

## 하지 말 것

- 매 프레임 흔들림이나 효과를 새로 만드는 것(사건에서만 만든다).
- 화면 전체를 번쩍이게 하는 것.
- 연출이 다음 입력을 막는 것. 모든 연출에는 끝나는 시간이 있다.
- 모든 순간에 같은 크기의 반응(최고 성공과 일반 성공이 구분되지 않으면 둘 다 약해진다).

## 접근성

- 깜빡임은 1초에 3번 이하.
- `prefers-reduced-motion`이면 흔들림·번쩍임·카메라 킥을 끄거나 크게 줄인다. 트윈과 소리는 유지한다.
- 설정에 흔들림 끄기, 소리 끄기를 둔다.
