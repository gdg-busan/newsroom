# GDG 부산 편집실

GDG 부산 운영진(6명)이 쓰는 내부 도구다. 회의록과 행사 기록을 관리하고, 회의에서 확정한 행사 정보와 회고를 재료로 Claude가 인스타그램·스레드 글을 만든다. 운영진은 글을 검토하고 승인만 한다.

- 설계 명세: [MVP](docs/superpowers/specs/2026-11-28-newsroom-design.md), [화면 구성 개편과 글 발행 분리](docs/superpowers/specs/2026-11-28-editorial-redesign-design.md)
- 구현 계획: [MVP](docs/superpowers/plans/2026-11-28-newsroom-mvp.md), [화면 구성 개편](docs/superpowers/plans/2026-11-28-editorial-redesign.md)
- 개발 방식(기능 추가·수정 전에 읽는다): [`docs/agents/development.md`](docs/agents/development.md)

공개 저장소이므로 코드·테스트·문서·이슈에는 가상 데이터만 쓴다.

## 스택

Next.js(App Router) · React · TypeScript · Tailwind · Firebase(Auth, Firestore) · Anthropic SDK · Vercel(Hobby) · GitHub Actions(예약·생성·발행 작업). 구조는 Feature-Sliced Design이다.

## 로컬 실행

Node 22와 pnpm 10이 필요하다(`mise.toml`에 버전이 있다). mise를 쓰면 `mise run dev`, `mise run emulators`, `mise run test`처럼 자주 쓰는 명령을 작업으로 부를 수 있다(목록: `mise tasks`).

```sh
pnpm install
cp .env.example .env.local   # 값을 채운다
pnpm dev
```

Firebase 에뮬레이터로 개발하려면 `.env.local`에 `NEXT_PUBLIC_USE_EMULATORS=1`을 넣는다. 값이 정확히 `1`일 때만 켜진다. 에뮬레이터에는 Java 21이 필요하다(Homebrew `openjdk@21`).

```sh
pnpm exec firebase emulators:start --only auth,firestore --project demo-newsroom
```

## 환경 변수

`.env.example`이 정본이다. Vercel에는 `NEXT_PUBLIC_USE_EMULATORS`를 제외한 모든 키를 넣는다. 이 키는 Vercel에 절대 설정하지 않는다.

| 이름                                                                     | 쓰는 곳                    | 얻는 곳                                                   |
| ------------------------------------------------------------------------ | -------------------------- | --------------------------------------------------------- |
| `NEXT_PUBLIC_FIREBASE_API_KEY`, `_AUTH_DOMAIN`, `_PROJECT_ID`, `_APP_ID` | Vercel(브라우저)           | Firebase 콘솔 → 프로젝트 설정 → 웹 앱                     |
| `NEXT_PUBLIC_USE_EMULATORS`                                              | 로컬                       | 에뮬레이터 사용 시 `1`                                    |
| `FIREBASE_SERVICE_ACCOUNT_JSON`                                          | Vercel, Actions            | Firebase 콘솔 → 서비스 계정 → 새 비공개 키(JSON 전체)     |
| `ANTHROPIC_API_KEY`                                                      | Vercel, Actions            | Anthropic Console                                         |
| `CARD_SIGNING_SECRET`                                                    | Vercel, Functions, Actions | 임의 값(`openssl rand -hex 32`)                           |
| `APP_BASE_URL`                                                           | Vercel, Functions, Actions | 배포 주소. `https://`여야 인스타그램 게시를 시도한다      |
| `GITHUB_DISPATCH_TOKEN`                                                  | Vercel                     | `generate.yml`을 실행할 수 있는 토큰(Actions 쓰기 권한만) |
| `TICKETA_API_KEY`                                                        | Vercel, Actions            | 티켓타코 API 키. 없으면 연동이 꺼진다                     |
| `TICKETA_WEBHOOK_SECRET`                                                 | Vercel                     | 임의 값(`openssl rand -hex 32`). 없으면 웹훅 경로는 404다 |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`                   | Vercel, 로컬               | 아래 6번의 OAuth 클라이언트. 없으면 Calendar 연결이 없다  |

Meta(Instagram·Threads) 토큰은 환경 변수가 아니라 Firestore `system/meta`에 저장한다. 개발 담당이 아래 5번 순서로 한 번 넣고, 운영진은 아무것도 하지 않는다. 「설정 → Meta 연결」은 상태만 보여 준다.

## 테스트

```sh
pnpm test         # 단위 테스트
pnpm test:rules   # Firestore 보안 규칙(에뮬레이터, Java 21)
pnpm test:e2e     # Playwright 흐름·접근성(에뮬레이터, Java 21)
pnpm lint && pnpm typecheck
```

E2E는 포트 8080(Firestore), 9099(Auth), 3100(앱)을 쓴다. 에뮬레이터를 이미 띄웠다면 끄고 돌린다. 테스트용 앱은 `.next/e2e`에 따로 빌드하며 `.env*` 값을 읽지 않는다.

## 배포와 외부 서비스

GDG 공용 계정으로 만든다. 새로 설정하는 순서는 다음과 같다.

1. **Firebase**
   - Firestore를 `asia-northeast3`에 만들고 Google 로그인을 켠 뒤, 배포 도메인을 승인된 도메인에 추가한다.
   - 규칙과 인덱스를 올린다: `pnpm exec firebase deploy --only firestore:rules,firestore:indexes`. 프로젝트 권한이 있는 계정으로 로그인해야 한다(서비스 계정은 403이 났다).
   - 운영진 허용 목록을 시드한다: `SEED_ALLOWLIST=a@example.com,b@example.com pnpm exec tsx scripts/seed-settings.ts`(`FIREBASE_SERVICE_ACCOUNT_JSON` 필요, 이미 있으면 덮어쓰지 않는다).
2. **Vercel**: 저장소를 연결하고 Node.js 버전을 22.x로 맞춘다. 환경 변수를 위 표대로 넣는다.
3. **GitHub Actions**: 저장소 Secrets에 `ANTHROPIC_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `CARD_SIGNING_SECRET`, `APP_BASE_URL`, `TICKETA_API_KEY`를 넣는다. 예약·수동 실행 워크플로는 `main`에서 돈다.
4. **티켓타코**: API 키를 만들고 웹훅을 `https://<앱 주소>/api/webhooks/ticketa/<TICKETA_WEBHOOK_SECRET>`로 등록한다. 이벤트는 `order.completed`, `ticket.status_changed`, `ticket.updated`, `entry.created`, `entry.status_changed`, `entry.updated`다.
5. **Meta**: 비즈니스 포트폴리오 아래에 Meta 앱을 만든다(무료, 인증 없음).
   - Instagram: 로그인 구성에서 「Instagram API(통합 로그인)」를 고르고 GDG 계정을 Instagram 테스터로 추가한다. 대시보드에서 토큰을 발급하고 Instagram 계정 ID를 확인한다. 이 토큰은 `graph.facebook.com`에서 쓰며 만료되지 않는다.
   - Threads: GDG 계정을 Threads 테스터로 추가하고 Threads 앱의 「설정 → 웹사이트 권한 → 초대」에서 수락한다. 「사용자 토큰 생성기」로 장기 토큰(60일)을 받는다.
   - 두 토큰을 각각 파일에 저장하고(셸 기록에 남지 않게 명령줄 값으로 넣지 않는다) 서버 스크립트로 한 번 넣는다. `FIREBASE_SERVICE_ACCOUNT_JSON`이 환경에 있어야 한다.

     ```sh
     pnpm exec tsx scripts/connect-meta.ts \
       --instagram-token-file <파일> --instagram-account-id <숫자 ID> \
       --threads-token-file <파일>
     ```

     두 계정의 username이 `--expect-username`(기본 `gdg_busan`, 대소문자 무시)과 다르면 아무것도 저장하지 않고 종료 코드 1로 끝난다. 하나만 넣어도 된다. 출력은 대상 프로젝트 id, 플랫폼·username·만료뿐이다. `FIRESTORE_EMULATOR_HOST`가 설정돼 있으면 `--emulator` 없이는 중단한다. 일부만 저장되고 실패하면 저장된 플랫폼과 실패한 플랫폼을 알려 주므로, 다시 실행해 실패한 쪽만 넣는다. 끝나면 토큰 파일을 지운다.
   - 이후 Threads는 주간 작업이 갱신하고 Instagram은 만료되지 않는다.
6. **Google 연결**(Calendar 회의 초대, 설문 응답 시트 읽기): GDG 계정의 refresh token을 Firestore `system/google`에 저장한다. 운영진은 아무것도 하지 않는다.
   1. 브라우저에서 GDG 계정(`contact.gdgbusan@gmail.com`)으로 로그인했는지 확인한다.
   2. Google Cloud 프로젝트 `newsroom-72406`에서 Google Calendar API와 Google Sheets API를 켠다.
   3. OAuth 동의 화면(외부, 앱 이름 「GDG 부산 편집실」)에 권한 `calendar.events`·`spreadsheets.readonly`·`openid`·`email`을 넣고 게시 상태를 「프로덕션」으로 둔다. 「테스트」 상태의 refresh token은 7일 뒤 만료된다. 확인되지 않은 앱 경고는 승인할 때 한 번 넘긴다.
   4. 「데스크톱 앱」 OAuth 클라이언트를 만들고 client id·secret을 Vercel(Production)과 개발 담당 로컬 환경에 넣는다. 값은 화면이나 로그에 출력하지 않는다.
   5. 로컬에서 연결 스크립트를 실행한다. `FIREBASE_SERVICE_ACCOUNT_JSON`과 위 두 값이 환경에 있어야 한다.

      ```sh
      pnpm exec tsx scripts/connect-google.ts
      ```

      대상 Firebase 프로젝트와 승인 주소를 출력한다. 주소를 GDG 계정으로 로그인한 브라우저에서 열고 승인하면 `127.0.0.1`의 임시 포트로 결과를 받아 저장한다. 계정이 `--expect-email`(기본 `contact.gdgbusan@gmail.com`, 대소문자 무시)과 다르면 저장하지 않고 종료 코드 1로 끝난다. 「refresh token을 받지 못했습니다」가 나오면 GDG 계정의 [서드 파티 연결](https://myaccount.google.com/connections)에서 앱을 해제하고 다시 실행한다. `FIRESTORE_EMULATOR_HOST`가 설정돼 있으면 `--emulator` 없이는 중단한다.
   6. 시트 읽기 권한을 더한 뒤에는 Sheets API 사용 설정 → `pnpm exec tsx scripts/connect-google.ts` 다시 실행으로 다시 연결한다. 이전에 연결했다면 설정에 「시트 읽기 권한이 없습니다」가 보인다. `spreadsheets.readonly` 추가로 동의 화면을 다시 검토받아야 하는지는 미확인이다.

알려진 제약: `pnpm-workspace.yaml`의 overrides로 `firebase-admin`의 `jwks-rsa`를 3.2.2에 고정했다. 4.x는 Vercel 함수에서 `ERR_REQUIRE_ESM`으로 서버 API가 모두 실패한다.

### Firebase 예약 발행 전환

1. 운영 배포 승인 후 GDG 공용 Firebase 프로젝트의 Blaze 결제 연결을 확인한다. 함수 실행 계정에는 Firestore의 게시 데이터 읽기·쓰기와 카드 서명 비밀값 읽기 권한이 필요하다.
2. `pnpm exec firebase functions:secrets:set CARD_SIGNING_SECRET --project <프로젝트 ID>`에서 Vercel과 같은 값을 입력한다. `functions/.env.<프로젝트 ID>`에 `APP_BASE_URL=https://<운영 앱 도메인>`을 넣는다. 함수는 실행 계정으로 인증한다.
3. 저장소 루트에서 `pnpm install --frozen-lockfile` 후 `pnpm exec firebase deploy --only functions:publishDue --project <프로젝트 ID>`로 예약 함수를 배포한다. 배포하면 기존에 승인한 글도 첫 회차부터 발행 대상이므로 운영 전환 시점을 맞춘다.
4. Cloud Scheduler의 서울 리전에서 5분 주기 자동 실행 기록과 함수 로그의 게시 결과를 확인한 뒤 GitHub 저장소의 Actions 변수 `PUBLISH_SCHEDULER`를 `firebase`로 설정한다. 전환 중 두 작업이 겹치면 같은 글의 Firestore 잠금과 채널별 게시 기록을 사용한다. 되돌릴 때는 이 변수를 삭제해 GitHub 정기 실행을 복원하고 Firebase 스케줄을 일시 중지한다.

3일·5일·15일 뒤의 예약도 승인 시 저장한 날짜와 시각을 따른다. 해당 시각 이후 첫 실행에서 처리하므로 브라우저를 닫아도 된다. 승인 취소한 글과 직접 올리기로 설정한 글은 자동 발행 대상에서 빠진다.

## 운영 메모

- **Claude 월 한도**: 「설정」의 월 사용 한도(기본 100달러, `monthlyCapUsd`)에 가까워지면 기술 소식 글 생성부터 멈춘다. 모든 Claude 호출은 `@/shared/lib/claude`를 거쳐 사용량을 기록한다.
- **Threads 토큰 갱신**: `refresh-meta-tokens` 워크플로가 매주 월요일 08:00(서울)에 장기 토큰을 갱신한다. 60일 안에 한 번도 갱신하지 못하면 만료되므로 실패 알림을 확인한다.
- **Instagram 토큰 폐기**: Instagram 토큰은 만료일이 없어 폐기(테스터 제거, 비밀번호 변경)돼도 설정 화면에 만료 경고가 뜨지 않는다. 실패는 글의 게시 상태에 오류 190으로 나타나므로, 이 오류가 보이면 개발 담당이 `scripts/connect-meta.ts`로 Instagram 토큰을 다시 넣는다.
- **Google Calendar 다시 연결**: 설정에 「다시 연결이 필요합니다」가 보이면 GDG 계정의 refresh token이 철회·만료된 것이다(비밀번호 변경, 앱 연결 해제 등). 개발 담당이 `pnpm exec tsx scripts/connect-google.ts`를 다시 실행한다.
- **예약 작업**: Firebase 예약 함수가 5분마다 자동 발행할 글을 확인한다. 전환 전에는 GitHub Actions의 `publish`가 15분 주기로 실행되며, 전환 후에도 수동 실행할 수 있다. 나머지 예약 작업은 티켓타코 인원 동기화 매일 08:00(`sync-ticketa`), 행사 글 자동 일정 매일 08:00(`plan-event-posts`, 예정일이 가까운 단계의 초안 생성을 `generate.yml`로 요청하고 게시는 승인 뒤에만 한다. 저장소 기본 토큰을 쓰므로 따로 넣을 Secret은 없다), 기술 소식 매주 월요일 09:00(`weekly-news`). 시각은 서울 기준이다.
- **웹훅 비밀값 교체**: 웹훅 주소에 비밀값이 들어 있어 Vercel 요청 로그에 남는다. 로그 열람 권한을 제한하고, 값이 새면 `TICKETA_WEBHOOK_SECRET`을 바꾼 뒤 티켓타코의 웹훅 주소도 함께 바꾼다.
