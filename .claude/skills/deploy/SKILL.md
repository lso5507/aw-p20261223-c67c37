---
name: deploy
description: 8단계 Preview 배포(GitHub 비공개 저장소, Vercel 연동, 환경변수 등록)와 운영 서버 배포(deploy_production) 절차. deployer가 배포·재배포·운영 배포를 맡았을 때 읽는다. 기능 구현과 리뷰에는 쓰지 않는다.
---

# 배포 절차

## 8단계의 첫 작업: GitHub 비공개 저장소

서비스를 배포하기 **전에** 작업 공간 전체(git 저장소 루트)를 GitHub 비공개 저장소에 올린다.

1. 이미 연결돼 있는지 먼저 확인한다. `git remote get-url origin`이 성공하면 새로 만들지 말고 4로 간다 (재개 시 중복 생성 방지).
2. `gh auth status`로 인증을 확인한다. 실패하면 `ask_user`로 "서버의 gh 로그인이 필요하다"고 알리고 멈춘다. 다른 인증 방법으로 우회하지 않는다.
3. 커밋하지 않은 변경을 커밋한 뒤 저장소를 만든다:
   `gh repo create aw-<프로젝트 ID> --private --source=. --remote=origin --push`
   - 같은 이름의 저장소가 이미 있으면 덮어쓰지 말고 `ask_user`로 알린다.
4. `gh repo view --json visibility,url`로 **visibility가 PRIVATE인지 확인**한다. PRIVATE가 아니면 즉시 `ask_user`로 알리고 멈춘다.
5. 이후 커밋은 `git push origin HEAD:preview`로 올린다. **main에는 저장소를 만들 때(3)만 push한다** (Vercel 연결 후 main push는 Vercel production 배포가 되는데, 운영은 Vercel을 쓰지 않는다). 저장소 URL은 `state/progress.md`와 9단계 완료 보고에 적는다.
- push하기 전에 비밀값(.env, 토큰, `.vercel/`)이 추적 대상이 아닌지 `git ls-files`로 확인한다.

## 8단계의 두 번째 작업: Vercel을 GitHub 저장소와 연동해 Preview 배포

배포는 CLI로 파일을 직접 올리지 않고, **GitHub 저장소 연동(Git Integration)**으로 한다. Vercel의 production 브랜치는 `main`이라 main push가 곧 production 배포다. 그래서 8단계는 **`preview` 브랜치 push로 Preview 배포**를 한다.

1. Vercel 프로젝트 `aw-<프로젝트 ID>`를 만들거나 연결한다 (`vercel link --yes --project aw-<프로젝트 ID>`, 토큰은 `--token "$VERCEL_TOKEN"`).
2. 앱 코드가 `app/` 아래 있으므로 프로젝트의 **Root Directory를 `app`**으로 설정한다. CLI로 할 수 없으면 Vercel REST API(`PATCH /v9/projects/<프로젝트>` 에 `{"rootDirectory":"app"}`)를 쓴다. 프레임워크와 빌드 명령도 앱에 맞는지 확인한다.
3. `vercel git connect <저장소 URL> --yes`로 저장소를 연결한다. 실패하면(대개 Vercel GitHub App이 이 저장소에 접근 권한이 없는 경우) `ask_user`로 "GitHub에서 Vercel 앱에 저장소 접근 권한을 주어야 한다"고 알리고 멈춘다. CLI 직접 배포로 우회하지 않는다.
4. `mcp__workflow__sync_vercel_env`를 `target: "preview"`로 호출해 환경변수를 등록한다 (아래 "배포 환경에 등록"). 이 도구가 배포 보호도 꺼서 요청자가 로그인 없이 Preview 주소를 연다.
5. `git push origin HEAD:preview`로 Preview 배포를 일으키고, 배포가 Ready가 될 때까지 상태를 확인한다 (`vercel ls`, `vercel inspect`). 빌드가 실패하면 로그를 보고 고친 뒤 다시 push한다 (반복 상한 적용).
6. Preview 주소에서 핵심 인수 조건을 검증한다 (WORKFLOW.md 8단계). 주소는 브랜치 고정 주소(`vercel inspect`의 별칭 중 `-git-preview-`가 들어간 `*.vercel.app`)를 쓴다.
7. 9단계 보고에 저장소 URL, Vercel 프로젝트 이름, Preview 주소, 배포된 커밋 해시를 적고, "운영(production) 배포는 요청하면 진행한다"고 안내한다.

## 배포 환경에 등록 (8단계)

`app/.env.local`은 데몬이 쓰는 비밀 파일이며 git에 올리지 않는다(`.gitignore`의 `.env.*`). Vercel 환경변수는 `vercel env add`로 직접 넣지 않고 **`mcp__workflow__sync_vercel_env`로만** 등록한다 (`vercel link` 후, 값은 응답에 나오지 않는다):

- `target: "preview"`: 8단계 Preview 배포 전. `app/.env.local` 값 전부(PG는 테스트 키)가 Preview에 등록된다. 배포 보호(Vercel 로그인)를 꺼서 주소를 아는 사람은 누구나 접속할 수 있다. `.env.local`에 값을 새로 받았으면 다시 호출한다.
- 운영은 Vercel에 등록하지 않는다. `deploy_production`이 `app/.env.local` 값(PG 키만 라이브로 교체)을 운영 서버에 직접 넣는다.

## 운영 배포 (사용자가 요청할 때만)

사용자가 스레드에서 운영(production) 배포를 요청했을 때만 한다("운영 배포해줘", "프로덕션 배포" 등). 9단계 이후에 요청이 와도 같은 절차다. 운영은 Vercel이 아니라 데몬이 관리하는 운영 서버이며, 주소는 `https://<서브도메인>.swai.ai.kr`이다.

1. 배포할 커밋이 Preview에서 인수 조건을 통과한 커밋인지 확인한다. 아니면 먼저 Preview로 검증한다. `app/`에 커밋하지 않은 변경이 없어야 한다(데몬은 HEAD 커밋의 `app/`만 배포한다).
2. **서브도메인**: 첫 운영 배포면 사용자가 요청에서 주소를 정했으면 그 값을, 아니면 서비스 이름을 짧은 영문 소문자·숫자·하이픈(3~40자)으로 정한다. 사용자가 회사 랜딩페이지(서브도메인 없는 `swai.ai.kr` 자체)에 올리라고 했으면 `@`로 한다. 이미 운영 배포한 프로젝트는 비워 둔다(바꿀 수 없다).
3. `mcp__workflow__deploy_production`을 호출한다(`subdomain`). 데몬이 설치·빌드·실행·nginx·인증서까지 하고 운영 주소를 돌려준다. 몇 분 걸린다. PG 키는 데몬이 라이브 키로 바꾸고, 라이브 키가 아직 없으면 PG 키 없이 배포된다(운영 결제 비활성, `infra` 스킬 PG). `sync_vercel_env`는 호출하지 않는다.
   - 앱은 운영 서버에서 `next start`(Next.js), `npm start`(start 스크립트), 또는 정적 파일(`dist/`·`out/`·`build/`)로 실행된다. Vercel 전용 기능(`api/` 서버리스 함수, Edge 미들웨어 전용 API, Vercel KV 등)에 기대는 앱은 그대로 돌지 않으니, 빌드·실행 실패가 돌아오면 원인을 보고 고친 뒤 커밋하고 다시 호출한다(반복 상한 적용).
   - DB를 쓰는 앱이면 데몬이 운영 DB(개발·Preview와 분리)를 연결하고 빌드 전에 `db:migrate`를 실행한다(`infra` 스킬 DB). 스크립트가 없거나 마이그레이션이 실패하면 고쳐서 커밋하고 다시 호출한다. 운영 DB를 직접 조회·수정하지 않는다.
   - "DNS 레코드가 없습니다", "운영 배포가 설정되지 않았습니다", 운영 DB 발급 실패, 서브도메인 충돌은 `ask_user`로 알리고 멈춘다(충돌이면 다른 서브도메인을 제안한다).
4. 운영 주소에서 결제를 제외한 핵심 인수 조건을 검증한다. **라이브 결제는 실행하지 않는다.**
5. `post_update`로 운영 주소, 배포된 커밋 해시, 라이브 PG 키 설정 여부(도구 응답 기준)를 보고한다.
