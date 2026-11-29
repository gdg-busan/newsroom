# 행사 후기 재료(설문·사진)와 만족도 대시보드 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 행사가 끝나면 설문 시트 링크로 응답을 가져와 행사별·종합 만족도 대시보드를 보고, 올린 행사 사진으로 후기 캐러셀을 만들며, 게시하면 사진을 지운다. 회의 만들기의 참석자 전체 선택과 대화상자 잘림도 고친다.

**Architecture:** 설문은 서버가 GDG 계정 연결(`system/google`)로 Sheets API를 읽는다. 열 분류(Claude 제안 → 운영진 확인)를 거쳐 개인정보 열을 버린 정규화 응답을 `surveys/{eventId}`에 저장하고, 대시보드는 그 문서를 순수 함수로 집계해 CSS 막대로 그린다. 사진은 브라우저에서 1080×1350 JPEG로 줄여 `events/{eventId}/photos/{photoId}`(미리보기)와 `…/blob/full`(원본)에 두고, 기존 서명 카드 경로가 사진 슬라이드면 그 JPEG를 돌려준다. 사진 글은 Claude가 표지·마무리·대체 텍스트만 쓰고 코드가 사진 슬라이드를 끼운다.

**Tech Stack:** Next.js 16 App Router, Firebase(Firestore, Admin SDK), Google Sheets API v4(`fetch`로 직접 호출), Anthropic SDK(기존 `ClaudeCaller`), sharp, zod, TanStack Query, Vitest·Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-11-29-event-review-design.md`

## Global Constraints

- 공개 저장소: 테스트·문서·스크린샷에는 가짜 응답·가짜 사진만 쓴다. 실제 응답 값, 이메일, 이름, 연락처를 출력하거나 커밋하지 않는다.
- 참가자 개인정보를 Firestore에 저장하지 않고 Claude에도 보내지 않는다. 타임스탬프 열과 제목이 `/이메일|email|성함|이름|연락처|전화|phone|번호/i`에 맞는 열은 항상 `exclude`다.
- Cloud Storage·Vercel Blob을 쓰지 않는다. 사진은 Firestore 문서에 둔다. 원본 문서 `data`는 1,000,000바이트 이하(보안 규칙), 브라우저 목표는 800,000바이트 이하다.
- 사진 크기 1080×1350(4:5, 가운데 자르기), JPEG 품질 0.85에서 0.1씩 낮춰 0.45까지. 미리보기 270×338.
- 한 행사에 사진 30장까지 올리고, 후기 글에는 1~8장을 고른다. 캐러셀은 표지 + 사진 + 마무리로 최대 10장이다.
- OAuth 권한: `https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/spreadsheets.readonly openid email`. `drive.readonly`는 쓰지 않는다.
- Claude는 `@/shared/lib/claude`의 호출기로만 부른다. 새 사용 종류는 `'survey'`다.
- 공통 항목 키: `overall, content, relevance, usefulness, difficulty, ops, networking, revisit, recommend, good, improve, topics, other`. 점수는 1~5(5가 가장 좋음), 긍정률은 4~5점 비율, 선택 문항은 `positiveValues`에 든 값의 비율이다.
- 30일 정리: 올린 지 30일이 지났는데 게시된 글에 쓰이지 않은 사진은 매일 작업이 지운다.
- 화면은 명세 §11.1(접근성)·§11.2(교정지 디자인)를 따르고 `src/shared/ui` 컴포넌트와 토큰만 쓴다. 차트 라이브러리를 더하지 않는다. 막대는 잉크·보조 글자 톤이고 값은 숫자로 함께 쓴다.
- 화면 문구는 `~합니다`체, 버튼은 동작 이름이다. 이 계획에 적힌 문구는 그대로 쓴다.
- FSD 계층과 `pnpm lint`(Biome·steiger)·`pnpm typecheck`·`pnpm test`를 지킨다. 화면을 바꾼 Task는 브라우저로 열어 확인하고 `tests/e2e/screens.spec.ts` 캡처를 직접 본다.
- 커밋은 경로를 지정한다. 사용자 작업 파일(`.gitignore`, `mise.toml`, `.env*`)을 넣지 않는다. 커밋 메시지에 AI 작성 표기를 넣지 않는다.
- 외부 콘솔 작업(Sheets API 사용 설정, 권한을 더한 재연결)은 Task 안에서 하지 않는다. 「합친 뒤 확인」에서 사용자 확인 후 개발 담당이 GDG 계정으로 한다.

## Review Focus

1. 시트 제목에 개인정보 단어가 없어도 값이 이메일·전화번호 형식인 열(예: 「후속 연락처 남겨 주세요」가 아닌 「Elice 관심 있으신 분」)이 있으면 저장되면 안 된다 → Task 38 `forcedExclude` 테스트에 값 형식 검사(값의 절반 이상이 이메일·전화 형식이면 `exclude`)를 더한다.
2. 같은 시트를 다시 가져오는 사이 문항(열)이 추가·삭제되면, 운영진이 확인한 분류가 엉뚱한 열에 붙으면 안 된다 → Task 39에서 저장 요청의 `columns[].header`가 서버가 다시 읽은 머리글과 순서까지 같지 않으면 409를 돌려주는 테스트.
3. 사진 글을 게시한 뒤 사진이 지워져도 글 화면·카드 경로가 깨지면 안 된다 → Task 43 미리보기 테스트(게시 완료 사진 슬라이드는 「게시 후 사진을 지웠습니다」), 카드 경로 404 테스트.
4. 자동 발행이 실패·재시도 중일 때 사진이 지워지면 다시 올릴 수 없다 → Task 44에서 `failed`·잠금 중인 글의 사진은 지우지 않는 테스트.
5. 사진 슬라이드가 있는 글에 AI 수정 「전체」를 걸면 사진 순서·`photo`가 바뀌거나 슬라이드 수 검사(3~5장)에 막히면 안 된다 → Task 43 수정 테스트.

---

### Task 36: 회의 만들기 참석자 전체 선택과 대화상자 잘림

**Files:**
- Modify: `src/features/schedule-meeting/ui/meeting-form.tsx`, 원인에 따라 `src/widgets/publish-calendar/ui/new-meeting-dialog.tsx` 또는 `src/shared/ui/dialog.tsx`
- Test: `src/features/schedule-meeting/ui/meeting-form.test.tsx`, `tests/e2e/meetings-calendar.spec.ts`, `tests/e2e/screens.spec.ts`

**Interfaces:**
- Consumes: 기존 `MeetingForm`, `NewMeetingDialog`
- Produces: 없음(화면만)

- [ ] **Step 1: 재현** — 에뮬레이터·가짜 데이터에 이름이 60자인 행사를 넣고 달력의 「새 회의」와 `/meetings/new`를 1280px·390px에서 열어 캡처한다. 행사·제목 칸이 어떻게 잘리는지와 원인(추정: 네이티브 `<select>`의 min-content 너비가 grid 열을 넓힘)을 보고서에 남긴다. 추정이 틀리면 실제 원인을 적고 그것을 고친다.
- [ ] **Step 2: 실패하는 테스트 작성**
  - `meeting-form.test.tsx`: 참석자 위에 체크박스 「전체 선택」이 있다 / 누르면 모든 참석자가 체크되고 제출 본문 `attendees`가 명단 전체 / 다시 누르면 모두 풀린다 / 한 명만 고르면 「전체 선택」이 `indeterminate`(`aria-checked="mixed"` 또는 `indeterminate` 속성) / 처음에는 아무도 고르지 않았다.
  - E2E: 60자 행사가 있는 상태에서 대화상자를 열고 `dialog.scrollWidth <= dialog.clientWidth`, 행사 선택칸과 제목 칸의 오른쪽 끝이 대화상자 안에 있다(1280px·390px). `screens.spec.ts`에 390px 대화상자 캡처를 더한다.
- [ ] **Step 3: 실행해 실패 확인** — `pnpm test src/features/schedule-meeting` → FAIL
- [ ] **Step 4: 구현** — 참석자 선택을 `useState<string[]>`로 들고, 제출은 그 상태를 쓴다. 「전체 선택」은 네이티브 체크박스와 `ref.indeterminate`로 만든다(목록이 네이티브 체크박스라 맞춘다). 잘림은 Step 1에서 확인한 원인을 고친다(추정이 맞으면 `<select>`에 `w-full min-w-0`).
- [ ] **Step 5: 통과 확인** — `pnpm test src/features/schedule-meeting && pnpm typecheck && pnpm lint && pnpm test:e2e` → PASS. 캡처를 열어 본다.
- [ ] **Step 6: 커밋** — `fix(meetings): 회의 만들기에 참석자 전체 선택 추가와 대화상자 잘림 수정`

### Task 37: Google 시트 읽기 권한과 시트 읽기

**Files:**
- Create: `src/shared/lib/google/sheets.server.ts`
- Modify: `scripts/connect-google.ts`(`SCOPE`), `src/shared/lib/google/oauth.server.ts`(`exchangeCode`가 `scope` 반환), `src/shared/lib/google/connect.server.ts`(`scopes` 저장), `src/shared/lib/google/tokens.server.ts`, `src/shared/lib/google/model.ts`, `src/features/manage-settings/ui/google-connection-panel.tsx`, `README.md`
- Test: `src/shared/lib/google/sheets.server.test.ts`, `src/shared/lib/google/connect.server.test.ts`, `src/shared/lib/google/tokens.server.test.ts`, `src/features/manage-settings/ui/google-connection-panel.test.tsx`

**Interfaces:**
- Consumes: `GoogleDeps`, `refreshAccessToken`, `GoogleApiError`, `GoogleReauthError`, `fakeGoogleFetch`(기존)
- Produces:
  - `SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets.readonly'`(`tokens.server.ts`)
  - `googleConnectionSchema`에 `scopes: z.string().default('')`. 예전 문서는 빈 값으로 읽는다.
  - `GoogleConnectionStatus`에 `canReadSheets: boolean`(`scopes`가 `SHEETS_SCOPE`를 포함하고 `status === 'ok'`).
  - `parseSpreadsheetId(url: string): string | null` — `/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/`
  - `class SheetAccessError extends Error`(403·404), `class SheetFormatError extends Error`(응답 탭 없음)
  - `readResponseSheet(deps: GoogleDeps, refreshToken: string, spreadsheetId: string): Promise<{ title: string; tab: string; rows: string[][] }>` — `GET https://sheets.googleapis.com/v4/spreadsheets/{id}?fields=properties.title,sheets.properties.title`로 탭을 읽고, `values:batchGet`(`'{탭}'!A1`)으로 A1이 「타임스탬프」인 첫 탭을 고른 뒤 `values/'{탭}'!A:ZZ`를 읽는다. `rows[0]`이 머리글이다. 짧은 행은 머리글 길이까지 `''`로 채운다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - `sheets.server.test.ts`: `parseSpreadsheetId('https://docs.google.com/spreadsheets/d/abc_DEF-1/edit?usp=sharing') === 'abc_DEF-1'`, 다른 주소는 `null` / 탭 두 개 중 A1이 「타임스탬프」인 탭을 고른다 / 그런 탭이 없으면 `SheetFormatError` / 403·404면 `SheetAccessError` / 그 밖은 `GoogleApiError`이고 메시지에 access token(`at-fake`)이 없다 / 짧은 행이 머리글 길이로 채워진다.
  - `connect.server.test.ts`: 토큰 응답의 `scope`를 `scopes`로 저장한다.
  - `tokens.server.test.ts`: `scopes`가 없는 예전 문서가 파싱되고 `canReadSheets: false` / `SHEETS_SCOPE`를 포함하면 `true` / `status: 'reauth'`면 `false`.
  - `google-connection-panel.test.tsx`: 연결됐지만 `canReadSheets: false`이면 「시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.」를 보인다. 패널 제목은 「Google 연결」로 바꾼다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/shared/lib/google src/features/manage-settings` → FAIL
- [ ] **Step 3: 구현** — 탭 이름은 작은따옴표를 두 번 써서 이스케이프한다. `SCOPE`에 `SHEETS_SCOPE`를 더한다. README의 Google 연결 절에 「Sheets API 사용 설정 → `pnpm exec tsx scripts/connect-google.ts` 다시 실행」과 동의 화면 변경 여부는 미확인이라는 메모를 더한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(google): 설문 시트 읽기 권한과 응답 시트 읽기 추가`

### Task 38: 설문 엔티티와 집계

**Files:**
- Create: `src/entities/survey/index.ts`, `src/entities/survey/model/schema.ts`, `src/entities/survey/model/columns.ts`, `src/entities/survey/model/aggregate.ts`, `src/entities/survey/model/factories.ts`, `src/entities/survey/api/survey-repo.ts`
- Modify: `src/entities/event/model/schema.ts`(`review`), `src/entities/event/model/factories.ts`, `src/features/edit-event/model/delete-event.ts`(`surveys/{eventId}` 삭제), `CONTEXT.md`(없으면 만든다: 설문, 공통 항목, 후기 사진)
- Test: `src/entities/survey/model/columns.test.ts`, `src/entities/survey/model/aggregate.test.ts`, `src/entities/event/model/schema.test.ts`, `src/features/edit-event/model/delete-event.test.ts`(있으면 수정)

**Interfaces:**
- Produces:
  - `eventSchema.review: z.object({ albumUrl: z.string(), sheetUrl: z.string() }).default({ albumUrl: '', sheetUrl: '' })`
  - `SURVEY_CATEGORIES`(Global Constraints 순서), `SURVEY_CATEGORY_LABELS`(명세 표의 이름), `type SurveyCategory`, `COLUMN_KINDS = ['scale','choice','text','exclude']`, `type ColumnKind`
  - `surveyColumnSchema = { header: string, kind, category, opsLabel?: string, scale?: Record<string, number>, positiveValues?: string[] }`, `type SurveyColumn`
  - `surveyThemeSchema = { keyword, summary, count: number }`, `surveyThemesSchema = { good: SurveyTheme[], improve: SurveyTheme[], topics: SurveyTheme[], insights: string[] }`
  - `surveySchema = { eventId, sheetUrl, sheetTitle, importedAt, importedBy, responseCount, columns: SurveyColumn[], responses: Record<string, number | string>[], truncated: boolean, themes: SurveyThemes | null, themesAt: string | null }` — 키는 열 번호 문자열. 저장 스키마는 느슨하게(배열 길이 제한 없음).
  - `surveyOverviewSchema = { items: { keyword, summary, eventIds: string[] }[], topics: { keyword, summary, eventIds: string[] }[], generatedAt }`
  - `columns.ts`: `forcedExclude(header: string, values: string[]): boolean`, `columnDigest(header: string, values: string[]): { header: string; count: number; distinct?: string[]; avgLength: number }`(값 종류 10개 이하일 때만 `distinct`), `opsLabelOf(header: string): string | undefined`(대괄호 안), `normalizeResponses(rows: string[][], columns: SurveyColumn[]): Record<string, number | string>[]`(`exclude` 열 제외, `scale`은 대응표로 점수, 대응 없는 값과 빈 값은 키를 빼고, `text`는 앞뒤 공백 제거 후 빈 값 제외), `fitToDocLimit(survey: Survey, maxBytes = 900_000): Survey`(JSON 길이가 넘으면 주관식 답을 300자로 자르고 `truncated: true`), `themesToSummaryText(t: SurveyThemes): string`, `stripContacts(text: string): string`(이메일·전화 형식 제거)
  - `aggregate.ts`: `type ColumnStat = { header; category; opsLabel?; n: number; mean: number | null; positiveRate: number | null; buckets: { top: number; positive: number; rest: number } | null; distribution: { value: string; count: number }[] }`, `columnStats(survey: Survey): ColumnStat[]`, `eventDashboard(survey: Survey): { responseCount: number; kpis: { overall: number | null; usefulness: number | null; revisit: number | null }; session: ColumnStat[]; ops: ColumnStat[]; difficulty: ColumnStat[] }`, `overviewRows(entries: { eventId: string; title: string; date: string; survey: Survey }[]): { eventId; title; date; values: Partial<Record<'overall'|'content'|'relevance'|'usefulness'|'ops'|'networking'|'revisit', { mean: number | null; positiveRate: number | null }>> }[]`(날짜순)
  - `survey-repo.ts`(클라이언트): `subscribeSurvey(eventId, onData, onError)`, `subscribeSurveys(onData, onError)`(`surveys` 전체), `subscribeSurveyOverview(onData, onError)`(`surveyOverview/latest`). 깨진 문서는 `safeParse`로 건너뛰고 id만 로그.
  - `makeSurvey(overrides?)`(가짜 데이터, 열 4개·응답 4건)

- [ ] **Step 1: 실패하는 테스트 작성**
  - `columns.test.ts`: `forcedExclude('타임스탬프', …)`, `('이메일 주소', …)`, `('경품 당첨자 확인을 위한 성함을 입력해 주세요.', …)`, `('연락처를 남겨주세요!', …)`가 `true` / `('오늘 행사에 전반적으로 얼마나 만족하셨나요?', ['매우 좋았다'])`는 `false` / 제목은 무해해도 값의 절반 이상이 `a@b.dev`·`010-0000-0000` 형식이면 `true`(Review Focus 1) / `columnDigest`가 값 종류 11개면 `distinct`가 없다 / `opsLabelOf('행사 운영에 얼마나 만족하셨나요? [다과]') === '다과'` / `normalizeResponses`: 대응 `{ '1 매우 만족': 5, '5 매우 불만족': 1 }`(Builder Day 운영 방향)과 `{ '5 (매우 만족)': 5, '1 (매우 불만)': 1, '4': 4 }`(I/O 방향)이 모두 5=좋음으로 바뀐다 / `exclude` 열 키가 결과에 없다 / `fitToDocLimit`이 큰 입력의 주관식을 300자로 자르고 `truncated: true` / `stripContacts('연락은 a@b.dev 또는 010-1234-5678')`에 둘 다 없다 / `themesToSummaryText`가 「우수 평가」「개선 요청」「희망 주제」「운영 시사점」 제목 줄을 가진다.
  - `aggregate.test.ts`(가짜 응답 5건: 점수 5,5,4,3,1): `mean === 3.6`, `positiveRate === 0.6`, `buckets === { top: 2, positive: 1, rest: 2 }` / 선택 문항 `positiveValues: ['예']`, 값 `예,예,아니오` → `positiveRate ≈ 0.667` / `difficulty`는 `mean`·`positiveRate`가 `null`이고 `distribution`만 있다 / `eventDashboard`의 `kpis.revisit`은 `revisit` 열의 긍정률, 열이 없으면 `null` / `overviewRows`가 날짜순이고 없는 항목은 키가 없다.
  - 행사 스키마: `review`가 없는 예전 문서가 빈 값으로 파싱된다.
  - 행사 삭제: `surveys/{eventId}`도 함께 지운다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/entities/survey src/entities/event src/features/edit-event` → FAIL
- [ ] **Step 3: 구현** — 순수 함수만. 비율은 0~1 숫자로 두고 표시할 때 백분율로 바꾼다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(survey): 설문 엔티티와 만족도 집계 추가`

### Task 39: 설문 가져오기 서버 경로

**Files:**
- Create: `src/features/import-survey/index.ts`, `src/features/import-survey/api/classify.server.ts`, `src/features/import-survey/api/save-survey.server.ts`, `src/features/import-survey/api/themes.server.ts`, `src/features/import-survey/api/survey-client.ts`, `src/features/import-survey/model/prompts.ts`, `app/api/events/[id]/survey/classify/route.ts`, `app/api/events/[id]/survey/route.ts`, `app/api/events/[id]/survey/themes/route.ts`, `app/api/surveys/overview/route.ts`
- Modify: `src/shared/lib/claude/usage.ts`(`'survey'`), `src/shared/lib/claude/budget.ts`(필요하면 `'survey'` 한도 규칙: `eventPost`와 같게)
- Test: `src/features/import-survey/api/*.server.test.ts`, `app/api/events/[id]/survey/**/route.test.ts`, `app/api/surveys/overview/route.test.ts`

**Interfaces:**
- Consumes: Task 37 `readResponseSheet`, `parseSpreadsheetId`, `SheetAccessError`, `SheetFormatError`, `readGoogleConnection`, `markGoogleReauth`, `googleOAuthClient`; Task 38 `forcedExclude`, `columnDigest`, `opsLabelOf`, `normalizeResponses`, `fitToDocLimit`, `stripContacts`, `surveySchema`, `surveyThemesSchema`, `surveyOverviewSchema`, `SURVEY_CATEGORIES`; `ClaudeCaller`, `verifyOperator`(기존 경로 방식)
- Produces:
  - `classifySurvey(deps: { db; google: GoogleDeps | null; caller: ClaudeCaller }, eventId: string, sheetUrl: string): Promise<{ sheetTitle: string; columns: SurveyColumn[] }>` — 강제 제외 열은 Claude에 보내지 않고 `exclude`로 채운다. 기존 `surveys/{eventId}`에 같은 `header`가 있으면 그 분류를 쓰고 새 열만 Claude에 보낸다. Claude에는 `columnDigest`만 넘긴다.
  - `saveSurvey(deps, eventId, input: { sheetUrl: string; columns: SurveyColumn[]; by: string }): Promise<{ responseCount: number }>` — 시트를 다시 읽어 머리글이 `columns[].header`와 순서까지 같지 않으면 `SurveyHeaderMismatchError`(Review Focus 2). 다시 강제 제외를 적용한다(클라이언트가 `exclude`를 풀어도 막는다). `normalizeResponses` → `fitToDocLimit` → `surveys/{eventId}` 저장, `events/{eventId}.review.sheetUrl` 갱신. 그다음 `buildThemes`를 한 번 부르고 실패해도 저장은 성공으로 둔다.
  - `buildThemes(deps: { db; caller }, eventId): Promise<SurveyThemes>` — `text` 열 답만 Claude에 보낸다(열 제목·공통 항목과 함께). 결과 문자열마다 `stripContacts`. `themes`·`themesAt` 저장.
  - `buildOverview(deps: { db; caller }): Promise<SurveyOverview>` — 모든 `surveys`의 `themes.improve`·`themes.topics`를 행사 id와 함께 넘긴다. `surveyOverview/latest`에 저장.
  - 경로(모두 `verifyOperator` 먼저):
    - `POST /api/events/{id}/survey/classify` `{ sheetUrl }` → 200 `{ sheetTitle, columns }`
    - `POST /api/events/{id}/survey` `{ sheetUrl, columns }` → 200 `{ responseCount }`, 머리글 불일치 409
    - `POST /api/events/{id}/survey/themes` → 200 `{ themes }`
    - `POST /api/surveys/overview` → 200 `{ overview }`
    - 오류 응답 `{ error }` 문구: 링크 형식 오류 400 「Google 시트 주소가 아닙니다.」 / 연결 없음·권한 없음 409 「Google 시트를 읽을 수 없습니다. 개발 담당에게 Google 연결을 요청해 주세요.」 / `SheetAccessError` 409 「시트를 열 수 없습니다. contact.gdgbusan@gmail.com에 보기 권한이 있는지 확인해 주세요.」 / `SheetFormatError` 409 「설문 응답 탭(첫 칸이 「타임스탬프」)을 찾지 못했습니다.」 / 머리글 불일치 409 「시트의 문항이 바뀌었습니다. 다시 가져와 주세요.」 / 예산 초과 409 기존 문구.
  - `survey-client.ts`: `classifySurveyRequest(eventId, sheetUrl)`, `saveSurveyRequest(eventId, body)`, `rebuildThemesRequest(eventId)`, `rebuildOverviewRequest()` — `getIdTokenOrThrow`로 Bearer, 실패하면 `body.error`로 던진다.

- [ ] **Step 1: 실패하는 테스트 작성**(`fakeFirestore`, `fakeGoogleFetch`, 가짜 `ClaudeCaller`)
  - `classify`: Claude 요청 문자열에 가짜 이메일 `p1@example.test`·가짜 이름이 없다 / 이메일 열이 `exclude` / 기존 문서에 같은 머리글이 있으면 그 분류를 쓰고 Claude에는 새 열만 간다 / 연결에 시트 권한이 없으면 Sheets 호출 0회.
  - `save`: 머리글이 하나 다르면 `SurveyHeaderMismatchError`, 문서 쓰기 0회 / 클라이언트가 이메일 열을 `text`로 보내도 저장 문서에 이메일 값이 없다 / 저장 후 `review.sheetUrl` 갱신 / Claude 요약이 실패해도 `responseCount` 반환, `themes: null`.
  - `themes`: 결과에 들어간 `a@b.dev`가 저장 전에 지워진다 / `text` 열이 없으면 Claude 호출 없이 빈 묶음.
  - 경로: 운영진 아님 403 / 위 오류 문구와 상태 코드 / 응답 본문에 refresh token이 없다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/features/import-survey app/api/events app/api/surveys` → FAIL
- [ ] **Step 3: 구현** — 프롬프트(`model/prompts.ts`)는 분류·요약·종합 세 개다. 분류는 열마다 `{ kind, category, scale?, positiveValues? }`를 zod 스키마로 받는다. 요약 프롬프트는 시트 [만족도 요약 대시보드]의 「주요 정성적 피드백 요약」처럼 묶음마다 핵심어·한 줄 요약·응답 수를 내고, 사람 이름·연락처를 쓰지 말라고 지시한다. Vercel 응답 마감(300초) 안에 끝나도록 기존 경로의 제한 시간 방식을 따른다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(survey): 설문 시트 가져오기와 주관식 요약 서버 경로 추가`

### Task 40: 행사 화면 후기 재료와 설문 가져오기 화면

**Files:**
- Create: `src/features/import-survey/ui/survey-import.tsx`, `src/features/import-survey/ui/column-review-table.tsx`
- Modify: `src/widgets/event-detail/ui/event-detail.tsx`(「회고·만족도」 → 「후기 재료」, 링크 두 칸), `src/features/edit-event/ui/event-form.tsx`(`retro` 구역에 `review.albumUrl`·`review.sheetUrl`)
- Test: `src/features/import-survey/ui/survey-import.test.tsx`, `src/widgets/event-detail/ui/event-detail.test.tsx`

**Interfaces:**
- Consumes: Task 39 `classifySurveyRequest`, `saveSurveyRequest`; Task 38 `Survey`, `SURVEY_CATEGORY_LABELS`, `themesToSummaryText`; `useGoogleConnection`
- Produces: `SurveyImport({ eventId: string; sheetUrl: string; survey: Survey | null; onApplySummary(text: string): void })`

- [ ] **Step 1: 실패하는 테스트 작성**
  - 링크 두 칸의 라벨은 「구글 포토 앨범 링크」·「설문 시트 링크」이고 「후기 재료 저장」으로 저장된다(기존 섹션 저장 방식).
  - 「응답 가져오기」 → 분류 표(열 `열 제목`·`종류`·`공통 항목`)가 보인다. 종류는 「점수」·「선택」·「주관식」·「제외」, 강제 제외 열은 「개인정보」 표시와 함께 바꿀 수 없다. 점수 문항은 펼치면 값별 점수 입력, 선택 문항은 긍정 값 체크.
  - 「저장」 → `saveSurveyRequest` 본문에 고친 분류가 들어간다 / 저장 뒤 「응답 60건을 가져왔습니다.」(건수는 응답 값) / 409면 `role="alert"`에 서버 문구.
  - 시트 권한이 없으면 버튼이 막히고 「시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.」.
  - 요약이 있으면 「만족도 요약에 넣기」 → `onApplySummary(themesToSummaryText(themes))`, 「요약 다시 만들기」 → `rebuildThemesRequest`.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/features/import-survey/ui src/widgets/event-detail` → FAIL
- [ ] **Step 3: 구현** — 분류 표는 `role="table"` 기반 표로 두고 390px에서는 규칙(「좁은 화면 표」)대로 쌓는다. 「만족도 요약에 넣기」는 기존 `surveySummary` 입력칸을 채우고 저장은 「후기 재료 저장」으로 한다.
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint` → PASS. 에뮬레이터·가짜 데이터로 화면을 열어 확인한다(분류 표, 오류, 권한 없음).
- [ ] **Step 5: 커밋** — `feat(events): 행사 후기 재료와 설문 가져오기 화면 추가`

### Task 41: 행사별 만족도 대시보드

**Files:**
- Create: `src/widgets/survey-dashboard/index.ts`, `src/widgets/survey-dashboard/ui/event-survey-dashboard.tsx`, `src/widgets/survey-dashboard/ui/stat-bar.tsx`
- Modify: `src/widgets/event-detail/ui/event-detail.tsx`(`SECTIONS`에 `['sec-survey', '만족도']`, 섹션 추가)
- Test: `src/widgets/survey-dashboard/ui/event-survey-dashboard.test.tsx`, `tests/e2e/screens.spec.ts`, `tests/e2e/a11y`(기존 axe 검사 대상에 행사 화면이 있으면 그대로)

**Interfaces:**
- Consumes: Task 38 `eventDashboard`, `ColumnStat`, `subscribeSurvey`, `SURVEY_CATEGORY_LABELS`
- Produces: `EventSurveyDashboard({ eventId: string })`, `StatBar({ stat: ColumnStat })`(Task 42도 쓴다)

- [ ] **Step 1: 실패하는 테스트 작성**
  - 설문이 없으면 「아직 가져온 설문이 없습니다.」(`EmptyState`).
  - 머리 줄 「응답 4명 · 2026-11-29 가져옴」, 핵심 숫자 네 칸 「응답 수」「전반 만족도」「도움 긍정률」「재참여 의향」. 값은 `4.80 / 5`, `96.7%` 형식, 없으면 「문항 없음」.
  - 세션·운영 세부 표: 문항마다 누적 막대와 긍정률. 막대는 `role="img"`이고 이름이 `매우 긍정 2명, 긍정 1명, 보통 이하 2명`이다.
  - 이해도는 값별 분포 막대만 있고 긍정률 칸은 「—」.
  - 주관식 요약은 「우수 평가」「개선 요청」「희망 주제」「운영 시사점」 네 묶음, 묶음마다 핵심어·요약·「응답 n건」. 원문은 `<details>`로 접힌다. `truncated`면 「일부 주관식 답은 길어서 잘라 저장했습니다.」.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/widgets/survey-dashboard` → FAIL
- [ ] **Step 3: 구현** — 막대 폭은 `style={{ width: '%' }}` 대신 `no-generic-styles` 규칙과 맞는 방식을 쓴다. 규칙에 막히면 `src/shared/ui`에 이름 있는 막대 컴포넌트를 만들고 `no-generic-styles.test.ts`에 이유를 적는다(규칙 「스타일 금지 규칙은 임의 값으로 피하지 않는다」).
- [ ] **Step 4: 통과 확인** — 같은 명령 + `pnpm typecheck && pnpm lint && pnpm test:e2e` → PASS. 가짜 설문 2건을 seed에 넣고 행사 화면 1280px·390px 캡처를 열어 본다.
- [ ] **Step 5: 커밋** — `feat(survey): 행사별 만족도 대시보드 추가`

### Task 42: 종합 만족도 대시보드

**Files:**
- Create: `app/(operator)/surveys/page.tsx`, `src/views/surveys/index.ts`, `src/views/surveys/ui/surveys-page.tsx`, `src/widgets/survey-dashboard/ui/survey-overview.tsx`
- Modify: `src/widgets/app-header/ui/app-header.tsx`(메뉴 「만족도」 `/surveys`, 「달력」 다음), `scripts/seed-emulator.ts`(가짜 설문 2건)
- Test: `src/widgets/survey-dashboard/ui/survey-overview.test.tsx`, `tests/e2e/screens.spec.ts`

**Interfaces:**
- Consumes: Task 38 `overviewRows`, `subscribeSurveys`, `subscribeSurveyOverview`, `subscribeEvents`; Task 39 `rebuildOverviewRequest`; Task 41 `StatBar`
- Produces: `SurveyOverview()`, `SurveysPage()`

- [ ] **Step 1: 실패하는 테스트 작성**
  - 문서 제목 「만족도 | GDG 부산 편집실」, `h1` 「만족도」.
  - 비교표 열 「행사」「전반 만족도」「세션 내용」「주제 적합도」「도움 정도」「운영」「네트워킹」「재참여」. 행은 행사 날짜순, 행사 이름은 `/events/{id}#sec-survey` 링크, 없는 값은 「—」.
  - 「다음 행사에 반영할 것」: 저장된 종합이 없으면 「아직 정리하지 않았습니다.」와 버튼 「정리하기」, 있으면 항목마다 요약과 출처 행사 이름, 버튼 「다시 정리」 → `rebuildOverviewRequest` 한 번, 진행 중 비활성.
  - 설문이 하나도 없으면 「가져온 설문이 없습니다. 행사 화면의 「후기 재료」에서 설문 시트를 가져와 주세요.」.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/widgets/survey-dashboard src/views/surveys` → FAIL
- [ ] **Step 3: 구현** — 비교표는 가로로 넘칠 수 있으므로 `overflow-x-auto relative`(규칙)로 둔다.
- [ ] **Step 4: 통과 확인** — `pnpm test && pnpm typecheck && pnpm lint && pnpm test:e2e` → PASS. `/surveys`를 1280px·390px에서 캡처해 보고 `scrollWidth`가 화면 폭 이하인지 확인한다.
- [ ] **Step 5: 커밋** — `feat(survey): 종합 만족도 대시보드 추가`

### Task 43: 후기 사진 저장·고르기와 사진 슬라이드 표시

**Files:**
- Create: `src/entities/review-photo/index.ts`, `src/entities/review-photo/model/schema.ts`, `src/entities/review-photo/model/selection.ts`, `src/entities/review-photo/api/photo-repo.ts`, `src/entities/review-photo/api/photo-repo.server.ts`, `src/features/upload-review-photos/index.ts`, `src/features/upload-review-photos/model/compress.ts`, `src/features/upload-review-photos/ui/review-photo-grid.tsx`
- Modify: `firestore.rules`, `src/entities/post/model/schema.ts`(`slideSchema.photo`, `postContentSchema` 슬라이드 상한 10), `src/entities/post/model/checks.ts`(사진 슬라이드 글자 수·빈 칸 검사 제외), `app/api/cards/[postId]/[slide]/route.tsx`, `app/(operator)/posts/[id]/page.tsx`(카드 주소 0~9), `src/widgets/post-preview/ui/post-preview.tsx`, `src/features/revise-post/api/revise-post.server.ts`·`model/merge-revision.ts`, `src/features/edit-event/model/delete-event.ts`(사진·원본 문서 삭제), `src/widgets/event-detail/ui/event-detail.tsx`(후기 재료에 격자)
- Test: `src/entities/review-photo/model/selection.test.ts`, `src/features/upload-review-photos/model/compress.test.ts`, `src/features/upload-review-photos/ui/review-photo-grid.test.tsx`, `tests/rules/review-photos.test.ts`, `src/entities/post/model/checks.test.ts`, `app/api/cards/[postId]/[slide]/route.test.ts`, `src/widgets/post-preview/ui/post-preview.test.tsx`, `src/features/revise-post/model/merge-revision.test.ts`, 행사 삭제 테스트

**Interfaces:**
- Produces:
  - `entities/post`: `slidePhotoSchema = z.object({ eventId: z.string(), photoId: z.string() })`, `type SlidePhoto`, `slideSchema`에 `photo: slidePhotoSchema.optional()`, `photoRefsOf(content: PostContent | null): SlidePhoto[]`, `hasPhotoSlides(content): boolean`
  - `entities/review-photo`: `MAX_PHOTOS_PER_EVENT = 30`, `MAX_SELECTED_PHOTOS = 8`, `PHOTO_TARGET_BYTES = 800_000`, `PHOTO_SIZE = { width: 1080, height: 1350 }`, `THUMB_SIZE = { width: 270, height: 338 }`, `reviewPhotoSchema = { id, thumb: Uint8Array(Bytes), width, height, size, uploadedAt, uploadedBy, selectedOrder: number | null, usedByPostId: string | null }`, `type ReviewPhoto`, `toggleSelection(photos: ReviewPhoto[], id: string): { id: string; selectedOrder: number | null }[]`(고른 순서 1부터, 풀면 뒤 번호를 당긴다, 8장이 차면 더 고르지 않는다), `moveSelection(photos, id, dir: -1 | 1)`
  - 클라이언트 `photo-repo.ts`: `subscribePhotos(eventId, onData, onError)`, `uploadPhoto(eventId, p: { full: Blob; thumb: Blob; by: string }): Promise<void>`(미리보기·원본 두 문서를 한 batch로), `updateSelection(eventId, changes)`, `deletePhotos(refs: SlidePhoto[]): Promise<void>`
  - 서버 `photo-repo.server.ts`: `readPhotoJpeg(db, ref: SlidePhoto): Promise<Buffer | null>`, `listEventPhotos(db, eventId): Promise<ReviewPhoto[]>`, `deletePhotosAdmin(db, refs: SlidePhoto[]): Promise<void>`
  - `compress.ts`: `centerCrop(w: number, h: number, ratio = 4 / 5): { sx; sy; sw; sh }`, `encodeUnderLimit(encode: (q: number) => Promise<Blob>, limit = PHOTO_TARGET_BYTES): Promise<Blob>`(0.85부터 0.1씩, 0.45에서도 넘으면 `PhotoTooLargeError`), `compressPhoto(file: File): Promise<{ full: Blob; thumb: Blob }>`(`createImageBitmap` + canvas)
  - `ReviewPhotoGrid({ eventId: string })`

- [ ] **Step 1: 실패하는 테스트 작성**
  - `selection.test.ts`: 세 장을 차례로 고르면 1·2·3 / 2번을 풀면 3번이 2번 / 8장이 찼으면 9번째는 바뀌지 않는다 / `moveSelection`이 앞뒤 번호를 맞바꾼다.
  - `compress.test.ts`: `centerCrop(4000, 3000)` → `{ sx: 800, sy: 0, sw: 2400, sh: 3000 }` / `encodeUnderLimit`이 크기 900K·700K를 내는 가짜 인코더에서 0.75에서 멈춘다 / 항상 넘으면 `PhotoTooLargeError`.
  - `review-photo-grid.test.tsx`: 버튼 「사진 올리기」(파일 입력 `accept="image/*" multiple`) / 「고른 사진 2장 / 올린 사진 5장」 / 사진 버튼은 `aria-pressed`이고 이름이 「사진 3, 2번째로 고름」 형식 / 「앞으로」「뒤로」로 순서 변경 / 30장이면 올리기 막힘과 「한 행사에 사진은 30장까지 올릴 수 있습니다.」 / 압축 실패면 「사진을 줄이지 못했습니다: {파일 이름}」.
  - `tests/rules/review-photos.test.ts`: 운영진이 `data` 999,999바이트 원본을 쓸 수 있다 / 1,000,001바이트는 거부 / 운영진 아님 거부 / 미리보기 문서 `thumb` 100,000바이트 초과 거부.
  - `checks.test.ts`: 사진 슬라이드(제목·본문 빈 값, `alt` 있음)에 길이·빈 칸 문제가 없다 / 사진 슬라이드 `alt`가 비면 `findMissingAlt`가 잡는다 / 슬라이드 7장 글이 `postContentSchema`로 파싱된다.
  - 카드 경로: 사진 슬라이드면 `readPhotoJpeg`의 JPEG를 `image/jpeg`로 돌려준다 / 사진 문서가 없으면 404(Review Focus 3) / 서명이 틀리면 403(기존).
  - 미리보기: 게시 완료 글의 사진 슬라이드는 이미지 대신 「게시 후 사진을 지웠습니다」와 게시물 링크.
  - 수정: 사진 슬라이드 범위의 수정은 `alt`만 바뀐다 / 「전체」 수정 뒤에도 사진 슬라이드의 위치·`photo`가 같다(Review Focus 5).
  - 행사 삭제: 그 행사의 사진·원본 문서가 함께 지워진다.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/entities/review-photo src/features/upload-review-photos src/entities/post app/api/cards src/widgets/post-preview src/features/revise-post src/features/edit-event && pnpm test:rules` → FAIL
- [ ] **Step 3: 구현**
  - 보안 규칙: 전체 허용 규칙에서 `events/{id}/photos/**` 쓰기를 빼고 전용 `match`에서 운영진·크기·문서 키를 검사한다. 읽기는 운영진.
  - 수정: 사진 글은 `toPhotoDraft`(Task 44)가 아직 없으므로, 이 Task에서는 병합 단계에서 원래 사진 슬라이드의 `photo`와 위치를 되살리고 사진 범위 수정은 `alt`만 받는다. 검증 스키마의 장수 제한은 원래 글의 장수를 따른다.
  - 행사 삭제: 사진 목록을 트랜잭션 전에 읽고 문서 두 개씩 지운다(30장이면 60건, 트랜잭션 500건 안).
- [ ] **Step 4: 통과 확인** — Step 2 명령 + `pnpm typecheck && pnpm lint` → PASS. 에뮬레이터에서 실제 JPEG 파일 몇 장으로 올리기·고르기·순서 바꾸기를 해 보고, 사진 슬라이드를 가진 가짜 글의 미리보기를 열어 본다.
- [ ] **Step 5: 커밋** — `feat(photos): 후기 사진 올리기·고르기와 사진 카드 내보내기 추가`

### Task 44: 사진 후기 글 만들기와 사진 지우기

**Files:**
- Create: `src/features/upload-review-photos/api/cleanup.server.ts`
- Modify: `src/shared/lib/claude/client.server.ts`(`images`), `src/entities/post/model/schema.ts`(`generatedPhotoContentSchema`, `assemblePhotoContent`, `toPhotoDraft`), `src/features/generate-post/api/pipeline.server.ts`, `src/features/generate-post/api/run-generation.server.ts`, `src/features/generate-post/model/prompts.ts`, `src/features/generate-post/model/material.ts`(앨범 링크), `src/features/revise-post/api/revise-post.server.ts`(사진 글은 `toPhotoDraft` 형식으로 수정), `src/entities/event/model/schedule.ts`, `src/features/plan-event-posts/api/plan-event-posts.server.ts`, `src/features/plan-event-posts/ui/schedule-table.tsx`, `scripts/plan-event-posts.ts`(정리 작업 호출), `src/features/publish-post/api/run-publish.server.ts`(게시 완료 후 삭제), `src/features/review-post/model/review-post.ts`(직접 기록 후 삭제)
- Test: 위 파일들의 테스트, `src/features/upload-review-photos/api/cleanup.server.test.ts`

**Interfaces:**
- Consumes: Task 43 `SlidePhoto`, `photoRefsOf`, `hasPhotoSlides`, `listEventPhotos`, `readPhotoJpeg`, `deletePhotosAdmin`, 클라이언트 `deletePhotos`
- Produces:
  - `ClaudeCaller.structured` 옵션에 `images?: { mediaType: 'image/jpeg'; data: string /* base64 */ }[]` — 사용자 메시지 앞에 이미지 블록으로 붙인다.
  - `generatedPhotoContentSchema = { cover: slide(title·body·alt 필수), closing: slide(같음), photoAlts: string[], caption: string, threads: { text: string } }`, `type GeneratedPhotoContent`, `assemblePhotoContent(g: GeneratedPhotoContent, photos: SlidePhoto[]): PostContent`(표지 → 사진(`alt = photoAlts[i] ?? ''`) → 마무리), `toPhotoDraft(c: PostContent): GeneratedPhotoContent | null`
  - `GenerateInput.photos?: { ref: SlidePhoto; jpegBase64: string }[]` — 있으면 초안·다시 쓰기를 사진 스키마로 받고 매번 조립해 검사한다.
  - `computeSchedule(event, auto, today, existingPostIds, opts?: { awaitingPhotos?: boolean })` — `awaitingPhotos`면 후기 단계는 `needsConfirm`.
  - `awaitingPhotos(event: Event, photos: { selectedOrder: number | null }[]): boolean` — `review.albumUrl.trim() !== ''`이고 고른 사진이 0장(`entities/event`가 아닌 위젯·기능에서 계산해 넘긴다).
  - `cleanupReviewPhotos(db, now: Date): Promise<{ deleted: number }>` — 모든 행사의 사진(`collectionGroup('photos')`)에서 지울 사진: `usedByPostId` 글이 `posted`, `usedByPostId` 글이 없음, 또는 `uploadedAt`이 30일 전보다 오래됐고 `usedByPostId` 글이 `posted`가 아님(없음 포함). 게시 잠금 중이거나 `failed`인 글이 쓰는 사진은 30일 규칙에서도 지우지 않는다.

- [ ] **Step 1: 실패하는 테스트 작성**
  - 스키마: `assemblePhotoContent`가 사진 3장이면 슬라이드 5장이고 순서가 입력 순서 / `toPhotoDraft(assemblePhotoContent(g, p))`가 `g`와 같다.
  - 파이프라인(가짜 `ClaudeCaller`): `photos`가 있으면 `structured`가 `images` 3개와 사진 스키마로 불린다 / 결과 슬라이드의 `photo`가 입력 순서 / 사진이 없으면 지금처럼 `generatedContentSchema`.
  - `runGeneration`: 후기 단계에서 고른 사진 2장·안 고른 사진 1장이면 고른 사진 `usedByPostId = postId`, 안 고른 사진과 원본 문서가 지워진다 / 다시 만들 때 이 글이 쓰던 사진은 지워지지 않는다 / 재료에 앨범 링크가 들어가고 스레드 프롬프트에 「앨범 링크를 넣는다」가 있다.
  - 수정: 사진 글의 「전체」 수정이 `toPhotoDraft` 형식으로 Claude에 가고 결과가 다시 조립된다.
  - `computeSchedule`: 회고가 있어도 `awaitingPhotos`면 후기 `needsConfirm` / 앨범 링크가 없으면 지금처럼 `due`.
  - 게시 완료: `run-publish`가 `posted`로 끝나면 `deletePhotosAdmin`이 그 글의 사진으로 한 번 불린다 / `failed`면 불리지 않는다(Review Focus 4) / 삭제가 실패해도 게시 결과는 `posted`. 직접 기록(`markPosted`)이 성공하면 클라이언트 `deletePhotos`가 불린다.
  - `cleanupReviewPhotos`: 게시된 글의 사진 삭제 / 31일 된 미사용 사진 삭제 / 29일 된 미사용 사진 유지 / `failed`·잠금 글의 31일 사진 유지 / 글이 없어진 사진 삭제.
- [ ] **Step 2: 실행해 실패 확인** — `pnpm test src/entities/post src/features/generate-post src/features/revise-post src/entities/event src/features/plan-event-posts src/features/publish-post src/features/review-post src/features/upload-review-photos src/shared/lib/claude` → FAIL
- [ ] **Step 3: 구현** — 생성 작업은 원본을 `sharp`로 540px 폭으로 줄여 base64로 넘긴다. 프롬프트에 「사진 속 인물 이름을 짐작해 쓰지 않는다」와 「대체 텍스트는 사진에 보이는 것만 쓴다」를 넣는다. `scripts/plan-event-posts.ts`는 계획 뒤에 `cleanupReviewPhotos`를 부르고 결과 건수만 로그에 남긴다. 「후기 글 만들기」는 기존 `useRequestGeneration`(`stage: 'review'`)를 그대로 쓴다. 이미 있고 게시 전이면 기존 다시 만들기 경로가 같은 id로 다시 만든다.
- [ ] **Step 4: 통과 확인** — Step 2 명령 + `pnpm typecheck && pnpm lint` → PASS
- [ ] **Step 5: 커밋** — `feat(photos): 사진 후기 글 만들기와 게시 후 사진 지우기 추가`

### Task 45: 흐름 E2E와 문서 정리

**Files:**
- Create: `tests/e2e/event-review.spec.ts`
- Modify: `scripts/seed-emulator.ts`, `tests/e2e/screens.spec.ts`, `docs/superpowers/specs/2026-11-28-newsroom-design.md`(§8.2·§8.3에 후기 재료·사진 캐러셀 요약과 이 명세 링크, §14-3을 「Cloud Storage는 쓰지 않는다(사진은 Firestore, 2026-11-29)」로), `docs/agents/development.md`(명세·계획 링크, 이 작업에서 나온 규칙), `README.md`
- Test: 위 E2E

**Interfaces:**
- Consumes: Task 36~44 화면

- [ ] **Step 1: E2E 작성**(에뮬레이터, Google·Claude는 호출하지 않는다): 가짜 설문·가짜 사진을 seed로 넣는다 → 행사 화면 「후기 재료」에서 사진 격자를 보고 두 장을 고른다 → 「만족도」 섹션 핵심 숫자가 seed 값과 같다 → `/surveys` 비교표에 행사 두 개가 날짜순으로 있다. 화면 캡처: 행사 후기 재료·만족도(1280·390), `/surveys`(1280·390).
- [ ] **Step 2: 실행** — `pnpm test:e2e` → PASS. 캡처를 열어 본다.
- [ ] **Step 3: 문서** — 위 문서를 고친다. 「구현하며 정한 규칙」에는 이 작업에서 나온 교훈만 근거(Task 번호)와 함께 더한다.
- [ ] **Step 4: 전체 확인** — `pnpm test && pnpm typecheck && pnpm lint && pnpm test:rules && pnpm build`(`NEXT_PUBLIC_FIREBASE_*` 없이) → PASS
- [ ] **Step 5: 커밋** — `test(e2e): 행사 후기 재료와 만족도 화면 흐름 추가`, 문서는 따로 `docs(specs): 후기 재료와 만족도 대시보드 반영`

---

## 합친 뒤 확인 (사람과 함께)

1. 개발 담당이 GDG 계정으로 로그인했는지 확인한 뒤, Google Cloud 프로젝트에서 Sheets API를 켠다(사용자 확인 후).
2. 동의 화면에 권한을 더해야 하는지 확인한다. 더해야 하면 Firebase 로그인 화면 영향과 함께 사용자에게 보고하고 확인받는다.
3. `pnpm exec tsx scripts/connect-google.ts`로 다시 연결하고 설정 화면에 시트 읽기 경고가 사라졌는지 본다.
4. 운영 행사 Builder Day에 실제 시트 링크로 「응답 가져오기」 → 분류 표에서 이메일·이름 열이 「개인정보」인지 확인 → 저장 → 앱이 응답 원본으로 만든 숫자를 시트 [만족도 요약 대시보드] 탭(응답 60명, 전반 만족도 평균 4.80)과 대조한다. 이 탭은 대조용이고 앱 입력이 아니다. I/O Extended는 정리된 탭 없이 응답 원본만 있으므로 가져온 뒤 응답 수(39건)와 문항별 분포를 시트 원본과 비교하고 `/surveys` 비교표를 본다.
5. 후기 사진 몇 장을 올려 후기 글을 만들고, 승인·게시 후 사진 문서가 지워졌는지 Firestore에서 확인한다.

## Spec 대응표

| 명세 | Task |
| --- | --- |
| 목표 1·2, 설계 1 | 36 |
| 목표 3, 설계 3 Google 연결 | 37 |
| 설계 3 가져오기 흐름·공통 항목·저장 | 38, 39 |
| 설계 2 후기 재료, 설계 3 운영진 확인·요약 넣기 | 40 |
| 목표 4, 설계 4 행사별 | 41 |
| 목표 5, 설계 4 종합 | 42 |
| 목표 6, 설계 5 올리기·고르기·내보내기 | 43 |
| 목표 6·7, 설계 5 후기 글 만들기·지우기·자동 계획 | 44 |
| 문서 함께 고치기 | 37, 38, 45 |
| 미확인 사항 1·2 | 합친 뒤 확인 1–3 |
| 미확인 사항 3 | 44 구현 시 Instagram 문서 확인(주석 「미확인」 규칙) |
| 미확인 사항 4 | 36 Step 1 |
