# 운영진 회의 Google Calendar 초대 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 편집실에서 회의를 만들면 GDG 계정 캘린더에 Meet 링크와 운영진 초대가 들어간 일정이 함께 생긴다.

**Architecture:** GDG 계정 refresh token을 `system/google`에 두고(연결 스크립트로 한 번 저장), 서버 경로가 회의 문서를 만든 뒤 Calendar API로 일정을 만든다. 결과는 회의 문서 `calendar` 필드에 남고, 화면(「새 회의」, 달력 대화상자, 회의 화면, 행사 상세)은 그 필드를 보여 준다.

**Tech Stack:** Next.js 16 App Router, firebase-admin, Google OAuth 2.0·Calendar API v3(`fetch`로 직접 호출), zod, TanStack Query, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-meeting-calendar-design.md`

## Global Constraints

- 주최 계정: `contact.gdgbusan@gmail.com`. 연결 스크립트 `--expect-email` 기본값도 이 값이다.
- OAuth 권한: `https://www.googleapis.com/auth/calendar.events openid email`만 요청한다. `access_type=offline`, `prompt=consent`.
- 토큰 문서: `system/google` = `{ refreshToken, accountEmail, connectedAt, status: 'ok' | 'reauth' }`. 토큰은 어떤 응답·로그·오류 메시지에도 담지 않는다.
- 환경 변수: `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`(선택 값, 없으면 연결 안 됨으로 본다). 회의록 링크는 기존 `APP_BASE_URL`.
- 일정: `calendarId: 'primary'`, `conferenceDataVersion=1`, `sendUpdates=all`, 시간대 `Asia/Seoul`, Meet 종류 `hangoutsMeet`, `requestId`=회의 id.
- 일정 제목: 행사가 있으면 `[행사 제목] 회의 제목`, 없으면 회의 제목. 설명: `회의록: {APP_BASE_URL}/meetings/{id}`.
- 길이 선택지: 30·60·90·120분, 기본 60. 저장 값이 없으면 60분으로 본다.
- 참석자는 `config/settings.allowlist` 안의 이메일만, 0명 허용.
- `calendar` 필드: `{ status: 'created', eventId, htmlLink, meetUrl } | { status: 'failed', reason: 'notConnected' | 'reauth' | 'error' }`. 없으면 초대를 보내지 않은 회의.
- 보안 규칙(`firestore.rules`)은 바꾸지 않는다.
- 공개 저장소: 테스트·문서·스크린샷에 가짜 값만 쓴다. 실제 토큰·client secret을 출력하지 않는다.
- 커밋에 사용자 작업 파일(`.gitignore`, `mise.toml`, `.env*`)을 넣지 않는다. `git commit -a`를 쓰지 않고 경로를 지정한다.
- 화면 문구는 `~합니다`체, 버튼은 동작 이름. 이 계획에 적힌 문구는 그대로 쓴다.
- FSD 계층(steiger)과 `pnpm lint`·`pnpm typecheck`·`pnpm test`를 지킨다.

## Review Focus

1. 같은 회의로 초대를 두 번 보내면(다시 보내기 연타, 필드 쓰기 실패 후 재시도) 일정이 하나만 있어야 한다 → Task 30의 409 테스트, Task 31의 「이미 created면 호출하지 않음」 테스트.
2. refresh token이 철회되면(`invalid_grant`) 회의는 남고 `reason: 'reauth'`, `system/google.status`가 `reauth`로 바뀌어 설정에 「다시 연결이 필요합니다」가 보여야 한다 → Task 30·31 테스트.
3. 명단 밖 이메일이나 다른 사람 이메일을 직접 보내면 400이어야 한다 → Task 32 테스트.
4. `heldAt`의 `+09:00`이 끝 시각 계산에서 사라지거나 UTC로 바뀌면 초대 시각이 어긋난다 → Task 30 `buildCalendarEvent` 테스트(시작 `2026-12-03T19:00:00+09:00`, 60분 → 끝 `2026-12-03T20:00:00+09:00`).
5. Google 오류 본문이나 토큰이 응답·로그로 새면 안 된다 → Task 29·30 테스트가 오류 메시지에 토큰 문자열이 없음을 확인한다.

## 준비 작업 (사람, Task 29 전)

1. 브라우저에서 GDG 계정(`contact.gdgbusan@gmail.com`)으로 로그인했는지 확인한다.
2. Google Cloud 프로젝트 `newsroom-72406`에서 Google Calendar API를 켠다.
3. OAuth 동의 화면(외부, 앱 이름 「GDG 부산 편집실」)에 권한 `calendar.events`·`openid`·`email`을 넣고 게시 상태를 「프로덕션」으로 둔다.
4. 「데스크톱 앱」 OAuth 클라이언트를 만들고 client id·secret을 Vercel(Production)과 개발 담당 로컬 환경에 넣는다. 값은 화면이나 로그에 출력하지 않는다.

코드 Task는 준비 작업 없이 가짜 호출로 진행할 수 있다. 실제 연결과 초대 확인은 「합친 뒤 확인」에서 한다.

---

### Task 29: Google 연결 저장과 연결 스크립트

**Files:**
- Create: `src/shared/lib/google/model.ts`, `src/shared/lib/google/index.ts`, `src/shared/lib/google/tokens.server.ts`, `src/shared/lib/google/oauth.server.ts`, `src/shared/lib/google/connect.server.ts`, `src/shared/lib/google/fake-google.server.ts`, `scripts/connect-google.ts`
- Modify: `src/shared/config/env.server.ts`, `.env.example`, `README.md`(외부 서비스·운영 메모), `docs/agents/development.md`(「구현하며 정한 규칙」)
- Test: `src/shared/lib/google/oauth.server.test.ts`, `src/shared/lib/google/connect.server.test.ts`, `src/shared/lib/google/tokens.server.test.ts`

**Interfaces:**
- Produces:
  - `model.ts`(클라이언트 안전): `type GoogleConnectionStatus = { connected: boolean; accountEmail: string | null; needsReauth: boolean }`
  - `tokens.server.ts`: `GOOGLE_DOC = 'system/google'`, `googleConnectionSchema`, `type GoogleConnection`, `readGoogleConnection(db): Promise<GoogleConnection | null>`, `writeGoogleConnection(db, c: GoogleConnection): Promise<void>`, `markGoogleReauth(db, refreshToken: string): Promise<void>`(저장된 토큰이 같을 때만 `status: 'reauth'`, 트랜잭션), `toGoogleStatus(c: GoogleConnection | null): GoogleConnectionStatus`
  - `oauth.server.ts`: `class GoogleReauthError extends Error`, `class GoogleApiError extends Error { status: number }`(메시지는 `Google API {status}`만), `type GoogleDeps = { fetch: typeof fetch; clientId: string; clientSecret: string }`, `refreshAccessToken(deps, refreshToken): Promise<string>`(`invalid_grant`면 `GoogleReauthError`), `exchangeCode(deps, { code, redirectUri, codeVerifier }): Promise<{ refreshToken: string; idToken: string }>`, `emailFromIdToken(idToken): string`(payload 디코드만, 서명 검증은 토큰 엔드포인트에서 직접 받은 값이라 생략)
  - `connect.server.ts`: `class ConnectGoogleError extends Error`, `connectGoogle(deps: GoogleDeps & { now: Date; save: (c: GoogleConnection) => Promise<void> }, opts: { code; redirectUri; codeVerifier; projectId; emulatorHost?: string; allowEmulator: boolean; expectEmail: string }): Promise<string[]>`(출력할 줄)
  - `fake-google.server.ts`: 테스트용 `fakeGoogleFetch(routes)` — URL·메서드별 응답을 돌려주는 `fetch` 대역
  - `env.server.ts`: `googleOAuthClient(): { clientId: string; clientSecret: string } | null`
- Consumes: `adminDb`, `firebaseServiceAccountJson`(기존)

- [ ] **Step 1: 실패하는 테스트 작성**
  - `oauth.server.test.ts`: `refreshAccessToken`이 `https://oauth2.googleapis.com/token`에 `grant_type=refresh_token`을 form으로 보내고 `access_token`을 돌려준다 / 응답 `{ error: 'invalid_grant' }`(400)이면 `GoogleReauthError` / 그 밖의 400·500이면 `GoogleApiError`이고 `message`에 refresh token 문자열 `rt-fake`가 없다 / `emailFromIdToken`이 base64url payload의 `email`을 읽는다.
  - `connect.server.test.ts`: 이메일이 `expectEmail`과 다르면 `ConnectGoogleError('contact.gdgbusan@gmail.com 계정이 아닙니다: other@gmail.com')`, `save`를 부르지 않는다 / `emulatorHost`가 있고 `allowEmulator`가 아니면 `ConnectGoogleError`, 교환 요청도 하지 않는다 / refresh token이 응답에 없으면(동의 생략) `ConnectGoogleError('refresh token을 받지 못했습니다. 앱 연결을 해제한 뒤 다시 시도해 주세요')` / 성공하면 `{ refreshToken, accountEmail, connectedAt: now.toISOString(), status: 'ok' }`로 `save`하고 줄 `['대상 Firebase 프로젝트: <projectId>', 'Google Calendar 연결됨: contact.gdgbusan@gmail.com']`을 돌려준다.
  - `tokens.server.test.ts`(`fakeFirestore` 사용): `toGoogleStatus(null)` → `{ connected: false, accountEmail: null, needsReauth: false }`, `status: 'reauth'` → `connected: true, needsReauth: true`, 결과에 `refreshToken` 키가 없다 / `markGoogleReauth`는 저장된 토큰이 다르면 바꾸지 않는다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/shared/lib/google` → FAIL(모듈 없음)
- [ ] **Step 3: 구현** — Meta(`src/shared/lib/meta/*`, `scripts/connect-meta.ts`)의 구조와 오류 처리 방식을 따른다. `scripts/connect-google.ts`는 `node:http`로 `127.0.0.1`의 임의 포트에서 콜백을 받고, PKCE(`S256`)와 `state`를 쓰고, 승인 URL을 출력한다(브라우저는 개발 담당이 연다). 성공·실패 후 서버를 닫는다. 오류 출력은 `connect-meta.ts`처럼 직접 만든 오류만 메시지를 보이고 나머지는 이름과 상태만 보인다. `index.ts`는 `model.ts`만 내보낸다.
- [ ] **Step 4: 문서** — `.env.example`에 두 변수(빈 값, 한 줄 설명), README에 「준비 작업」 1–4와 `pnpm exec tsx scripts/connect-google.ts` 실행, 「다시 연결이 필요합니다」일 때 다시 실행하는 절차를 더한다. `development.md` 「문서 함께 고치기」의 명세·계획 목록에 이 명세와 계획을 링크하고, 「구현하며 정한 규칙」에 더한다: 「커밋은 경로를 지정해 만든다. `git commit -a`는 사용자 작업 파일(`.gitignore`·`mise.toml`)을 함께 넣는다(2026-11-29 C 설계 커밋에서 발생, 푸시 전 되돌림)」, 「OAuth 앱은 「프로덕션」으로 둔다. 「테스트」 상태의 refresh token은 7일 뒤 만료된다(Google OAuth 문서, Task 29)」.
- [ ] **Step 5: 통과 확인** — `pnpm test src/shared/lib/google && pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 6: 커밋** — 경로를 지정해 `feat(google): GDG 계정 Google 연결 저장과 연결 스크립트 추가`

### Task 30: Calendar 일정 만들기

**Files:**
- Create: `src/shared/lib/google/calendar.server.ts`
- Modify: `src/entities/meeting/model/schema.ts`
- Test: `src/shared/lib/google/calendar.server.test.ts`, `src/entities/meeting/model/schema.test.ts`(없으면 만든다)

**Interfaces:**
- Consumes: Task 29의 `GoogleDeps`, `refreshAccessToken`, `GoogleApiError`
- Produces:
  - `schema.ts`: `MEETING_DURATIONS = [30, 60, 90, 120] as const`, `DEFAULT_DURATION = 60`, `meetingCalendarSchema`(Global Constraints의 union), `meetingSchema`에 `durationMinutes: z.number().int().optional()`, `calendar: meetingCalendarSchema.optional()`
  - `calendar.server.ts`: `calendarEventId(meetingId: string): string`(`'mt' + hex(meetingId)` — base32hex 범위 안), `type MeetingEventInput = { meetingId; title; eventTitle: string | null; heldAt: string; durationMinutes: number; attendees: string[]; notesUrl: string }`, `buildCalendarEvent(input): object`, `createMeetingEvent(deps: GoogleDeps, refreshToken: string, input): Promise<{ eventId: string; htmlLink: string; meetUrl: string }>`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `calendarEventId('AbC123xyz')`가 `/^[a-v0-9]{5,1024}$/`에 맞고, 다른 id끼리 다르다.
  - `buildCalendarEvent`: 시작 `2026-12-03T19:00:00+09:00`, 60분 → `start: { dateTime: '2026-12-03T19:00:00+09:00', timeZone: 'Asia/Seoul' }`, `end.dateTime: '2026-12-03T20:00:00+09:00'` / 90분이면 `20:30` / 행사 제목 `DevFest`가 있으면 `summary: '[DevFest] 준비 회의'` / `description: '회의록: https://example.test/meetings/m1'` / `attendees: [{ email: 'a@gdg.dev' }]` / `conferenceData.createRequest: { requestId: 'm1', conferenceSolutionKey: { type: 'hangoutsMeet' } }` / `id: calendarEventId('m1')`.
  - `createMeetingEvent`: `POST https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all`에 Bearer access token을 보내고 `{ id, htmlLink, hangoutLink }`를 `{ eventId, htmlLink, meetUrl }`로 돌려준다 / 409면 `GET .../events/{calendarEventId}`로 기존 일정을 읽어 같은 모양으로 돌려준다(일정 하나) / 그 밖의 오류는 `GoogleApiError`이고 메시지에 access token이 없다 / `hangoutLink`가 없으면 `meetUrl: ''`.
  - 스키마: `durationMinutes`·`calendar` 없는 기존 회의 문서가 파싱된다 / `{ status: 'failed', reason: 'reauth' }`가 파싱된다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/shared/lib/google/calendar src/entities/meeting` → FAIL
- [ ] **Step 3: 구현** — 끝 시각은 `heldAt`의 오프셋 문자열을 그대로 붙여 만든다(`date-fns`·기존 `shared/lib/date` 도우미 재사용 가능하면 그것을 쓴다).
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck` → PASS
- [ ] **Step 5: 커밋** — `feat(google): 회의 Calendar 일정 만들기 추가`

### Task 31: 초대 보내기와 회의 만들기 서버 경로

**Files:**
- Create: `src/features/schedule-meeting/api/send-invite.server.ts`, `src/features/schedule-meeting/api/meeting-client.ts`, `src/features/schedule-meeting/index.ts`, `app/api/meetings/route.ts`, `app/api/meetings/[id]/calendar/route.ts`, `app/api/google/connection/route.ts`
- Modify: `src/entities/meeting/api/meeting-repo.ts`(`createMeeting` 삭제), `src/shared/config/env.server.ts`(필요하면 `appBaseUrl()` 접근자)
- Test: `src/features/schedule-meeting/api/send-invite.server.test.ts`, `app/api/meetings/route.test.ts`, `app/api/meetings/[id]/calendar/route.test.ts`, `app/api/google/connection/route.test.ts`

**Interfaces:**
- Consumes: Task 29 `readGoogleConnection`, `markGoogleReauth`, `toGoogleStatus`, `googleOAuthClient`; Task 30 `createMeetingEvent`, `meetingCalendarSchema`, `DEFAULT_DURATION`, `MEETING_DURATIONS`
- Produces:
  - `sendMeetingInvite(db, deps: { fetch: typeof fetch; client: { clientId; clientSecret } | null; appBaseUrl: string }, meetingId: string): Promise<MeetingCalendar>` — 회의를 읽고(이미 `created`면 호출 없이 그대로 반환), 행사 제목은 `events/{eventId}`를 새로 읽고, 연결 없음·클라이언트 없음 → `notConnected`, 저장 상태 `reauth`·`GoogleReauthError` → `reauth`(+`markGoogleReauth`), 그 밖의 오류 → `error`. 결과를 `meetings/{id}.calendar`에 쓰고 반환한다.
  - `POST /api/meetings` 본문(strict): `{ eventId: string | null, title: string(1–120, trim), heldAt: iso datetime with offset, durationMinutes: 30|60|90|120, attendees: string[], sendInvite: boolean }` → 201 `{ id, calendar: MeetingCalendar | null }`. 명단 밖 이메일·잘못된 본문 → 400 `{ error }`. 회의 문서는 `{ eventId, title, heldAt, durationMinutes, attendees, status: 'open' }`.
  - `POST /api/meetings/{id}/calendar` → 200 `{ calendar }`, 회의 없음 404.
  - `GET /api/google/connection` → `GoogleConnectionStatus`, `Cache-Control: no-store`.
  - `meeting-client.ts`(클라이언트): `createMeetingRequest(input): Promise<{ id: string; calendar: MeetingCalendar | null }>`, `sendInviteRequest(id): Promise<MeetingCalendar>`, `useGoogleConnection()`(queryKey `['google', 'connection']`, `staleTime: 60_000`) — `getIdTokenOrThrow`로 Bearer를 붙이고 실패하면 `body.error`로 던진다.
  - 모든 경로는 `verifyOperator` 먼저, 실패 시 기존 경로와 같은 401/403 응답.

- [ ] **Step 1: 실패하는 테스트 작성**(`app/api/posts/generate/route.test.ts`의 mock 방식, `fakeFirestore`, `fakeGoogleFetch` 사용)
  - `send-invite`: 연결 문서 없음 → `{ status: 'failed', reason: 'notConnected' }`가 회의 문서에 써지고 Google 호출 0회 / 이미 `created` → 호출 0회, 같은 값 반환 / `invalid_grant` → `reauth`, `system/google.status === 'reauth'` / Calendar 500 → `error` / 성공 → `created`와 `eventId`·`htmlLink`·`meetUrl` 저장 / 행사 있는 회의는 Calendar 요청의 `summary`가 `[행사 제목] …`.
  - `POST /api/meetings`: 운영진 아님 → 403 / 명단 밖 참석자 → 400, 회의 문서 0개 / `durationMinutes: 45` → 400 / `sendInvite: false` → 201, `calendar: null`, Google 호출 0회 / `sendInvite: true`+연결 없음 → 201, `calendar.reason === 'notConnected'`, 회의는 남음 / 참석자 0명 허용.
  - `POST /api/meetings/{id}/calendar`: 없는 id → 404 / 성공 → 200 `{ calendar: { status: 'created', … } }`.
  - `GET /api/google/connection`: 응답 본문 문자열에 `rt-fake`가 없다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/features/schedule-meeting app/api/meetings app/api/google` → FAIL
- [ ] **Step 3: 구현** — `createMeeting` 클라이언트 함수를 지우고 쓰던 곳(`meeting-new-page.tsx`)은 Task 32가 바꾸므로, 이 Task에서는 `meeting-new-page.tsx`의 호출만 `createMeetingRequest({ …, durationMinutes: DEFAULT_DURATION, sendInvite: false })`로 바꿔 빌드를 유지한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(meetings): 회의 만들기 서버 경로와 Calendar 초대 보내기 추가`

### Task 32: 회의 입력 양식과 회의 화면 초대 상태

**Files:**
- Create: `src/features/schedule-meeting/ui/meeting-form.tsx`, `src/features/schedule-meeting/ui/invite-status.tsx`, `src/features/manage-settings/ui/google-connection-panel.tsx`
- Modify: `src/views/meeting-new/ui/meeting-new-page.tsx`, `app/(operator)/meetings/new/page.tsx`(`date` 검색 값 전달), `src/widgets/meeting-board/ui/meeting-board.tsx`, `src/widgets/event-detail/ui/event-detail.tsx`, 설정 화면(`MetaConnectionPanel` 옆), `src/features/manage-settings/index.ts`
- Test: `src/features/schedule-meeting/ui/meeting-form.test.tsx`, `src/features/schedule-meeting/ui/invite-status.test.tsx`, `src/features/manage-settings/ui/google-connection-panel.test.tsx`, `src/views/meeting-new/ui/meeting-new-page.test.tsx`(수정)

**Interfaces:**
- Consumes: Task 31 `createMeetingRequest`, `sendInviteRequest`, `useGoogleConnection`; Task 30 `MEETING_DURATIONS`, `DEFAULT_DURATION`
- Produces:
  - `MeetingForm({ defaultEventId?: string; defaultDate?: string; onCreated: (r: { id: string; calendar: MeetingCalendar | null }) => void })` — 기존 「새 회의」 필드(행사·제목·일시·참석자) + 「길이」 선택(`shared/ui/select`, `30분`·`1시간`·`1시간 30분`·`2시간`, 기본 1시간) + 체크 「Google Calendar로 초대 보내기」(`shared/ui/checkbox`, 기본 켜짐). 연결 안 됨이면 체크 꺼짐·비활성과 안내 「Google Calendar가 연결되지 않아 초대를 보낼 수 없습니다.」, 다시 연결 필요면 「Google Calendar 연결이 끊겨 초대를 보낼 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.」. 제출 중 버튼 비활성. `defaultDate`가 `YYYY-MM-DD`가 아니면 무시한다.
  - `InviteStatus({ meeting: Meeting })` — 회의 화면 제목 아래:
    - `created`: 링크 「Meet 참여」(meetUrl, 빈 값이면 숨김)·「캘린더에서 보기」(htmlLink), 둘 다 `target="_blank" rel="noreferrer"`.
    - `failed`: `ErrorText` 「캘린더 초대를 보내지 못했습니다.」 + 이유(`notConnected`: 「Google Calendar가 연결되지 않았습니다.」, `reauth`: 「Google Calendar 연결이 끊겼습니다. 개발 담당에게 다시 연결을 요청해 주세요.」, `error`: 「Google Calendar 요청이 실패했습니다.」) + 버튼 「다시 보내기」.
    - 없음: 버튼 「캘린더 초대 보내기」.
    - 버튼은 `sendInviteRequest`를 부르고 진행 중 비활성, 회의 구독이 결과를 다시 그린다.
  - `GoogleConnectionPanel()` — 설정의 「Google Calendar 연결」 구역: 「contact.gdgbusan@gmail.com 연결됨」 / 「다시 연결이 필요합니다」 / 「연결되지 않음」, 설명 「연결은 개발 담당이 서버에서 합니다. 운영진은 할 일이 없습니다.」
  - 행사 상세 회의 줄: `calendar.status === 'created'`이고 `meetUrl`이 있으면 「Meet」 링크(새 탭)를 제목 뒤에 더한다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `meeting-form`: `defaultDate='2026-12-03'`이면 날짜 입력이 `2026-12-03`, 시각 입력은 비어 있고, 시각 `19:00`을 넣어 제출하면 본문 `heldAt`이 `2026-12-03T19:00:00+09:00` / `defaultDate='nope'`이면 비어 있다 / 길이 기본 60, 2시간 고르면 본문 `durationMinutes: 120` / 연결 안 됨이면 체크 비활성·안내 문구, 본문 `sendInvite: false` / 제출 중 버튼 비활성 / 서버 오류면 `role="alert"` 「회의를 만들지 못했습니다. 다시 시도해 주세요.」(기존 문구).
  - `invite-status`: 세 상태별 문구·링크·버튼, 「다시 보내기」가 `sendInviteRequest('m1')`을 한 번 부른다.
  - `google-connection-panel`: 세 상태 문구, 응답 실패면 「Google Calendar 연결 상태를 불러오지 못했습니다.」.
  - `meeting-new-page`: 만든 뒤 `/meetings/{id}`로 이동(초대 실패여도 이동).
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/features/schedule-meeting src/features/manage-settings src/views/meeting-new` → FAIL
- [ ] **Step 3: 구현** — 일시 입력을 「날짜」(`type="date"`)·「시각」(`type="time"`) 두 칸으로 나누고 `seoulDateTimeToIso(date, time)`으로 합친다(설계자 판단: `datetime-local`은 날짜만 미리 채울 수 없다).
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(meetings): 회의 입력 양식에 길이·초대 선택과 회의 화면 초대 상태 추가`

### Task 33: 달력에서 바로 회의 만들기와 E2E

**Files:**
- Create: `src/widgets/publish-calendar/ui/new-meeting-dialog.tsx`
- Modify: `src/widgets/publish-calendar/ui/publish-calendar.tsx`, `tests/e2e/meetings-calendar.spec.ts`, `tests/e2e/screens.spec.ts`
- Test: `src/widgets/publish-calendar/ui/publish-calendar.test.tsx`(수정), 위 E2E

**Interfaces:**
- Consumes: Task 32 `MeetingForm`; `shared/ui/dialog`
- Produces: `NewMeetingDialog({ date: string | null; open: boolean; onOpenChange(open: boolean): void })`

- [ ] **Step 1: 실패하는 테스트 작성**
  - 단위: 달력 머리에 버튼 「새 회의」, 월간 표 각 날짜 칸과 좁은 화면 날짜 머리에 버튼 「이 날 회의 만들기」(접근 가능한 이름 `12월 3일 회의 만들기`) / 「12월 3일 회의 만들기」를 누르면 대화상자 제목 「새 회의」와 날짜 `2026-12-03`이 채워진 양식 / 만들면 대화상자가 닫히고 `role="status"` 알림 「회의를 만들었습니다.」와 링크 「회의 열기」(`/meetings/{id}`), 초대 실패면 알림이 「회의를 만들었습니다. 캘린더 초대는 보내지 못했습니다.」.
  - E2E(`meetings-calendar.spec.ts`, 에뮬레이터, Google 미연결): 달력에서 날짜 버튼 → 대화상자에서 제목·시각 입력, 초대 체크가 비활성인지 확인 → 만들기 → 달력 그 날짜에 회의가 보이고 「회의 열기」로 회의 화면에 가면 「캘린더 초대 보내기」 버튼이 있다. `screens.spec.ts`에 달력 대화상자 캡처 한 장 추가.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/widgets/publish-calendar` → FAIL
- [ ] **Step 3: 구현** — 날짜 버튼은 칸에 마우스를 올리거나 포커스가 칸 안에 있을 때 보인다(`group-hover`·`group-focus-within`). 키보드 포커스로도 닿아야 하므로 `display:none`이 아니라 투명도로 숨긴다. 알림은 달력 위에 두고 다음 만들기나 닫기 버튼으로 사라진다.
- [ ] **Step 4: 통과 확인** — `pnpm test && pnpm typecheck && pnpm lint && pnpm test:e2e` → PASS. 브라우저로 달력(넓은·좁은 폭)과 대화상자를 열어 확인한다.
- [ ] **Step 5: 커밋** — `feat(calendar): 달력에서 바로 회의 만들기 추가`

### Task 34: 회의 삭제와 캘린더 일정 취소

**Files:**
- Create: `app/api/meetings/[id]/route.ts`, `src/features/schedule-meeting/api/delete-meeting.server.ts`
- Modify: `src/shared/lib/google/calendar.server.ts`, `src/features/schedule-meeting/api/meeting-client.ts`, `src/features/schedule-meeting/index.ts`, `src/widgets/meeting-board/ui/meeting-board.tsx`
- Test: `src/shared/lib/google/calendar.server.test.ts`, `src/features/schedule-meeting/api/delete-meeting.server.test.ts`, `app/api/meetings/[id]/route.test.ts`, `src/widgets/meeting-board/ui/meeting-board.test.tsx`(없으면 만든다)

**Interfaces:**
- Consumes: Task 29 `readGoogleConnection`, `markGoogleReauth`, `GoogleReauthError`, `googleOAuthClient`; Task 30 `calendarEventId`; Task 31 경로 방식
- Produces:
  - `cancelMeetingEvent(deps: GoogleDeps, refreshToken: string, eventId: string): Promise<void>` — `DELETE https://www.googleapis.com/calendar/v3/calendars/primary/events/{eventId}?sendUpdates=all`, 404·410은 성공으로 본다.
  - `deleteMeeting(db, deps: { fetch; client }, meetingId): Promise<'deleted' | 'notFound' | { blocked: 'notConnected' | 'reauth' | 'error' }>`
  - `DELETE /api/meetings/{id}` → 200 `{ deleted: true }` / 404 / 409 `{ error, reason }`
  - `deleteMeetingRequest(id): Promise<void>`(실패하면 서버 `error`로 던진다)

- [ ] **Step 1: 실패하는 테스트 작성**
  - `cancelMeetingEvent`: 204 → 성공 / 410·404 → 성공 / 500 → `GoogleApiError`.
  - `deleteMeeting`: `calendar` 없음 → Google 호출 0회, 회의와 `blocks` 2건 삭제, 같은 `meetingId`의 `tasks`는 남음 / `created` → 취소 1회 후 삭제 / 연결 없음 → `{ blocked: 'notConnected' }`, 회의 남음 / `invalid_grant` → `{ blocked: 'reauth' }`, `system/google.status === 'reauth'`, 회의 남음 / 없는 id → `'notFound'`.
  - 경로: 운영진 아님 403 / 막힘 → 409와 `error` 문구(`notConnected`: 「Google Calendar가 연결되지 않아 캘린더 일정을 취소할 수 없습니다. 회의를 삭제하지 않았습니다.」, `reauth`: 「Google Calendar 연결이 끊겨 캘린더 일정을 취소할 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.」, `error`: 「캘린더 일정을 취소하지 못해 회의를 삭제하지 않았습니다. 잠시 뒤 다시 시도해 주세요.」).
  - 회의 화면: 「회의 삭제」 → 「정말 삭제」 → `deleteMeetingRequest('m1')` 후 `/meetings`로 이동 / 실패하면 `role="alert"`에 서버 문구, 화면에 남음. 캘린더 일정이 있으면 확인 단계 옆에 「참석자에게 취소 메일이 갑니다.」를 보인다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/shared/lib/google src/features/schedule-meeting app/api/meetings src/widgets/meeting-board` → FAIL
- [ ] **Step 3: 구현** — `blocks` 삭제는 Admin SDK `recursiveDelete`(가짜 Firestore가 지원하지 않으면 `blocks`를 읽어 batch 삭제)를 쓴다. 행사 상세의 「행사 삭제」 배치와 문구 방식을 따른다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS. E2E `meetings-calendar.spec.ts`에 회의 삭제 흐름(초대 없는 회의) 한 건 추가 후 `pnpm test:e2e` → PASS
- [ ] **Step 5: 커밋** — `feat(meetings): 회의 삭제와 캘린더 일정 취소 추가`

---

## 합친 뒤 확인 (사람과 함께)

1. 준비 작업 1–4를 GDG 계정으로 한다(계정 확인 먼저).
2. 개발 담당 로컬에서 `pnpm exec tsx scripts/connect-google.ts`를 운영 Firebase로 실행하고 설정에 「contact.gdgbusan@gmail.com 연결됨」을 확인한다.
3. 시험 회의 하나를 참석자 본인 1명으로 만들어 초대 메일, Meet 링크, 회의록 링크를 확인한다(실제 메일이 가므로 대상은 사용자가 정한다). 확인 후 편집실에서 그 회의를 삭제해 취소 메일과 캘린더 일정 삭제를 확인한다.

## Spec 대응표

| 명세 | Task |
| --- | --- |
| Google 연결(스크립트, `system/google`, 재연결 상태) | 29, 31(상태 경로), 32(설정 구역) |
| 회의 만들기 서버 경로, 명단 검증, 0명 허용 | 31 |
| Calendar 일정(Meet, 초대, 설명 링크, 고정 id, 409) | 30, 31 |
| `calendar`·`durationMinutes` 필드 | 30 |
| 다시 보내기 | 31, 32 |
| 「새 회의」 길이·초대 체크·`?date=` | 32 |
| 회의 화면 「Meet 참여」·「캘린더에서 보기」·실패 표시 | 32 |
| 달력에서 바로 만들기(대화상자, 알림) | 33 |
| 행사 상세 「Meet」 링크 | 32 |
| 회의 삭제와 일정 취소 | 34 |
| README·`.env.example`·규칙 | 29 |
