---
name: infra
description: 승인된 계획에 DB·AI·결제가 있을 때 발급된 자원을 앱에 붙이는 규칙(PostgreSQL 연결·마이그레이션, OpenRouter 호출, 토스페이먼츠 키 관리). app-builder 서버 모드와 리뷰, DB·AI·PG가 든 계획을 쓸 때 읽는다. 화면 제작에는 쓰지 않는다.
---

# DB · AI · PG 사용 규칙

## DB: 공유 PostgreSQL의 프로젝트 전용 스키마 (승인 후)

- `mcp__workflow__provision_database`를 호출하면 데몬이 `app/.env.local`에 `DATABASE_URL`, `DATABASE_SCHEMA`, `DATABASE_CA_CERT_B64`를 기록한다. 값을 출력하거나 옮겨 적지 않는다.
- 이 계정은 자기 스키마만 쓸 수 있고 `search_path`가 그 스키마로 잡혀 있다. 테이블 이름에 스키마를 붙이지 않아도 되며, `public`이나 다른 스키마를 쓰지 않는다.
- 연결은 SSL 필수이고 CA로 서버 인증서를 검증한다. `pg`(node-postgres) Pool을 기준으로 한다. Drizzle은 이 Pool을 그대로 쓰고, Prisma는 `@prisma/adapter-pg`로 이 Pool을 넘긴다. `rejectUnauthorized: false`로 검증을 끄지 않는다.

  ```ts
  import { Pool } from "pg";
  export const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { ca: Buffer.from(process.env.DATABASE_CA_CERT_B64!, "base64").toString() },
    max: 3, // 서버리스 환경: 계정당 동시 연결 20개 제한
  });
  ```
- 스키마 변경은 `app/` 안의 마이그레이션 파일로 남기고, 계획의 복구 방법에 되돌리는 절차를 적는다.
- **운영 DB는 따로다.** `app/.env.local`의 DB는 개발·Preview용이고, 운영(production)은 별도 DB 서버에 같은 이름의 스키마·계정을 쓴다. 운영 DB 접속 정보는 작업 공간에 오지 않고 운영 배포 때 데몬이 넣는다. 운영 DB는 처음에 비어 있으며 개발 데이터는 옮기지 않는다. 그래서 구조와 앱이 동작하는 데 필요한 기준 데이터는 모두 마이그레이션으로 만든다.
- **`app/package.json`에 `db:migrate` 스크립트를 반드시 둔다.** 운영 배포 때 빌드하기 전에 운영 DB에서 실행된다.
  - 접속은 환경변수(`DATABASE_URL`, `DATABASE_CA_CERT_B64`)로만 한다. `--env-file`을 스크립트에 넣지 않는다(로컬에서는 `node --env-file=.env.local …`로 따로 실행).
  - 적용 안 된 마이그레이션만 순서대로 적용하고, 다시 실행해도 안전해야 한다. 실패하면 0이 아닌 코드로 끝난다.
  - 배포 중에는 이전 버전 앱이 새 구조에서 잠시 돈다. 컬럼 삭제·이름 변경은 한 번에 하지 말고 두 번의 배포로 나눈다.

## AI: OpenRouter 프로젝트 전용 키 (승인 후)

- `mcp__workflow__provision_ai_key`를 호출하면 `app/.env.local`에 `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`이 기록된다. 키에는 지출 한도(기본 5 USD)가 걸려 있다.
- OpenAI 호환 API(`POST {OPENROUTER_BASE_URL}/chat/completions`)다. **서버 쪽(API 라우트·서버 액션)에서만** 호출한다. 키를 브라우저 코드로 보내지 않는다 (`NEXT_PUBLIC_` 등 공개 접두어 금지).
- 계획에 쓸 모델 ID와 요청당 예상 비용을 적는다. 한도 초과(HTTP 402)·속도 제한(429) 시 사용자에게 보이는 안내를 구현한다. 한도 증액이 필요하면 `ask_user`로 묻는다.

## PG: 토스페이먼츠 결제 (승인 후)

- 결제가 계획에 있으면 4단계부터 `.claude/skills/payments/SKILL.md`를 따른다(가맹점 정보, 주문서형 결제 흐름, 빌링 확장 구조, 검증). 6단계에서 `app-builder` 서버 모드와 화면 제작 에이전트에 이 스킬 경로를 넘긴다.
- `mcp__workflow__provision_payments`를 호출하면 가맹점 공유 **테스트** 키가 `app/.env.local`에 `TOSS_CLIENT_KEY`, `TOSS_SECRET_KEY`, `TOSS_SECURITY_KEY`(웹훅 서명 검증용)로 기록된다. 값을 출력하거나 옮겨 적지 않는다. 시크릿 키와 보안 키는 서버 코드에서만 읽는다.
- **환경별 키**: 로컬 개발·Preview는 테스트 키, 운영은 라이브 키다. 라이브 키는 작업 공간에 오지 않고, 운영 배포(`deploy_production`) 때 데몬이 운영 서버의 앱 환경에만 직접 넣는다. 라이브 키가 없으면 운영에는 PG 키가 없으므로, **PG 키가 없을 때 결제 버튼 대신 "결제 준비 중" 안내를 보여 주고 결제 API를 부르지 않게** 구현한다.
- 승인 후 세션에는 토스페이먼츠 공식 문서 MCP(`mcp__tosspayments-integration-guide__`)가 연결된다. 결제 구현 전에 이 도구로 문서를 확인한다.
- 지금은 가맹점 심사 중이라 라이브 키가 없다. **라이브 키로는 결제를 실행하지 않는다.** 라이브 키는 운영자가 데몬 `.env`에 넣는다.
- 웹훅 URL 등록은 운영자가 개발자센터에서 한다. 9단계 보고의 "운영자가 할 일"에 웹훅 URL을 적는다 (테스트: Preview 주소 기준, 라이브: 운영 배포 후 운영 주소 기준).
