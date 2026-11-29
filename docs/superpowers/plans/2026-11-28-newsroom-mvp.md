# GDG 부산 편집실 MVP 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 운영진이 앱에서 행사·회의록을 관리하고, Claude가 만든 인스타·스레드 글을 승인해 손으로 올릴 수 있는 MVP를 만든다.

**Architecture:** Next.js 웹 앱(Vercel)이 Firebase Auth·Firestore를 클라이언트 SDK로 직접 읽고 쓴다. 서버 데이터는 TanStack Query 캐시로 다루고, 실시간 데이터는 Firestore `onSnapshot` 결과를 같은 캐시에 넣는다. Claude 호출 중 짧은 것(회의 정리)은 Next.js API route에서, 긴 것(글 생성·소식 수집)은 GitHub Actions 작업에서 돌린다. 카드 이미지는 서명된 공개 URL의 `next/og` 경로가 그린다. 코드는 Feature-Sliced Design으로 나눈다.

**Tech Stack:** mise, pnpm, Node 22, TypeScript, Next.js 16(App Router), React 19, TanStack Query 5, jotai, zod 4, Tailwind CSS v4, shadcn/ui, react-hook-form 7 + `@hookform/resolvers`, date-fns 4 + `@date-fns/tz`, Firebase JS SDK 13, firebase-admin 14, `@anthropic-ai/sdk` 1.x, Biome 2, steiger + `@feature-sliced/steiger-plugin`, lefthook, Vitest 5, Testing Library, Playwright + `@axe-core/playwright`, `@firebase/rules-unit-testing`, firebase-tools, tsx.

**Spec:** `docs/superpowers/specs/2026-11-28-newsroom-design.md`

## Global Constraints

- 저장소는 public이다. 실제 회의록·운영 정보·비밀값을 커밋하지 않는다. 비밀값은 `.env.local`(gitignore), Vercel 환경 변수, GitHub Actions secret에 둔다. `.env.example`에는 키 이름만 둔다.
- 무료 사용량을 우선한다. 기존 Spark 환경은 Task 35를 운영에 적용할 때 Blaze 플랜으로 전환한다. Firebase 예약 함수를 사용하고 Cloud Storage는 쓰지 않는다. Vercel Hobby 함수는 최대 300초다.
- Claude 모델은 `claude-opus-5-5`다. 글 생성은 `output_config.effort: "high"`, 회의 정리는 `"medium"`이다. 거부 대응으로 `fallbacks: "default"`(beta `server-side-fallback-2026-07-01`)를 켠다. `stop_reason`이 `"refusal"`이면 내용을 읽지 않는다.
- 비용 단가는 Opus 5.5 입력 $4/MTok, 출력 $20/MTok이다. 월 한도 기본값은 $100이다.
- 날짜와 주 경계는 `Asia/Seoul` 기준이고 `@date-fns/tz`로 계산한다. 저장 형식은 날짜 `YYYY-MM-DD`, 시각 ISO 8601이다.
- SNS 생성 재료에는 행사의 공개 확정 정보, 행사 목적, 회고, 만족도 요약, 소식 원문, 운영진 메모만 넘긴다. `events/{id}/private/ops` 문서는 생성 코드가 읽지 않는다.
- FSD: Next.js 라우트는 루트 `app/`에 두고 `src/views`의 컴포넌트를 렌더링만 한다. `src/` 계층은 `app` → `views` → `widgets` → `features` → `entities` → `shared` 순서로만 import한다. 슬라이스는 `index.ts`(public API)로만 밖에 공개한다. `pnpm steiger src`가 통과해야 한다.
- 서버 데이터(Firestore, API route)는 TanStack Query로, 화면 상태는 jotai로 다룬다. 같은 데이터를 두 곳에 두지 않는다.
- 서버 전용 모듈은 파일 이름을 `*.server.ts`로 하고 클라이언트 컴포넌트에서 import하지 않는다. GitHub Actions 스크립트도 이 모듈을 쓰므로 `server-only` 패키지는 넣지 않는다.
- 문서 구조: 페이지마다 `header`·`nav`·`main` 랜드마크, 페이지당 `h1` 하나, 제목 단계를 건너뛰지 않는다. 내용에 맞는 요소(`ul`, `table`, `section`, `time`, `button`, `a`)를 쓴다. 루트는 `lang="ko"`다.
- 접근성: WCAG 2.2 AA. 키보드로 모든 동작이 가능하고 포커스가 보인다. 모든 입력에 `label`, 오류는 `aria-describedby`로 연결한다. 편집 잠금·생성 상태 변화는 `aria-live="polite"`로 알린다. 상태를 색으로만 구분하지 않는다. 아이콘만 있는 버튼에는 `aria-label`을 단다.
- SEO: 모든 페이지에 `robots: { index: false, follow: false }`, `app/robots.ts`는 전체 `Disallow`. `description`은 로그인 화면에만 둔다. `title`은 WCAG 2.4.2(Page Titled) 때문에 화면마다 `<화면 이름> | GDG 부산 편집실`로 둔다.
- 화면 문구는 한국어, 코드 식별자는 영어다.
- 커밋은 `type(scope): 한국어 요약` 형식이고, AI 작성 표기를 넣지 않는다. `main`에 직접 커밋하지 않는다. 커밋 전에 lefthook이 `biome check`와 `tsc --noEmit`을 돌린다.

## Review Focus

1. 공개 확정되지 않은 값이나 운영 정보가 생성 재료에 들어가면 안 된다 → Task 8 `buildEventMaterial` 테스트
2. 두 운영진이 같은 블록을 동시에 고치면 앞사람의 입력이 덮이면 안 된다 → Task 4 `canEditBlock` 테스트
3. 승인된 글이 쓴 공개 정보가 바뀌면 그 글은 「재확인 필요」로 돌아가야 한다 → Task 3 `postsNeedingRecheck` 테스트
4. Claude가 거부하거나 형식이 틀린 응답을 주면 기존 초안을 덮지 않고 `failed`로 남겨야 한다 → Task 8 `runGeneration` 테스트
5. 화면 낭독기·키보드 사용자가 회의록 잠금 상태와 글 생성 상태를 알 수 있어야 한다 → Task 4·8 컴포넌트 테스트, Task 13 axe 검사

---

## 파일 구조

```
mise.toml  biome.json  lefthook.yml  steiger.config.ts  components.json
playwright.config.ts  vitest.config.ts  firebase.json  firestore.rules  firestore.indexes.json
.env.example
.github/workflows/ci.yml  generate.yml  weekly-news.yml
public/fonts/                         # Pretendard (OFL)
app/                                  # Next.js 라우팅만
  layout.tsx  globals.css  robots.ts
  login/page.tsx
  (operator)/layout.tsx  events/page.tsx  events/[id]/page.tsx
  (operator)/meetings/new/page.tsx  meetings/[id]/page.tsx
  (operator)/calendar/page.tsx  posts/[id]/page.tsx  settings/page.tsx
  api/meetings/[id]/extract/route.ts
  api/posts/generate/route.ts
  api/cards/[postId]/[slide]/route.tsx
scripts/seed-settings.ts  run-generation.ts  weekly-news.ts
src/
  app/providers/                      # QueryClientProvider, jotai Provider, AuthGate
  views/                              # login, events-list, event-detail, meeting, meeting-new, calendar, post-detail, settings
  widgets/                            # app-header, event-detail, meeting-board, post-preview, publish-calendar, settings-panel
  features/
    auth/                             # 로그인 UI, verifyOperator.server
    edit-event/                       # 행사 저장 + 재확인 표시
    edit-meeting/                     # 블록 잠금·저장, 할 일 처리
    extract-meeting/                  # 회의 정리 서버 로직 + 패널
    generate-post/                    # 글 파이프라인, 재료, 생성 요청·worker
    collect-news/                     # 주간 소식 작업
    review-post/                      # 편집·승인·게시 기록
    manage-settings/                  # 설정 폼
  entities/
    event/  meeting/  task/  post/  settings/  style-sample/
  shared/
    config/env.ts                     # zod 환경 변수
    lib/firebase/  lib/claude/  lib/date/  lib/query/  lib/cards/
    ui/                               # shadcn/ui 컴포넌트
tests/rules/  tests/e2e/
```

각 슬라이스는 `model/`(스키마·순수 규칙), `api/`(Firestore 읽기·쓰기), `ui/`(컴포넌트)로 나누고 `index.ts`로 공개한다. 단위 테스트는 소스 옆 `*.test.ts(x)`다.

---

### Task 1: 프로젝트 뼈대, 도구, 공용 계층

**Files:**
- Create: 루트 설정 파일 전부(위 목록), `app/layout.tsx`, `app/globals.css`, `app/robots.ts`, `src/app/providers/index.tsx`, `src/shared/config/env.ts`, `src/shared/lib/date/seoul.ts`, `src/shared/lib/query/firestore-query.ts`, `src/shared/ui/`(shadcn `button`, `input`, `label`, `textarea`, `checkbox`, `dialog`, `select`, `tabs`, `badge`, `form`)
- Test: `src/shared/lib/date/seoul.test.ts`, `src/shared/lib/query/firestore-query.test.tsx`, `app/robots.test.ts`

**Interfaces:**
- Produces:
  - `serverEnv()`, `clientEnv` — zod로 검증한 환경 변수. 키: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `NEXT_PUBLIC_USE_EMULATORS`(선택), `FIREBASE_SERVICE_ACCOUNT_JSON`, `ANTHROPIC_API_KEY`, `CARD_SIGNING_SECRET`, `GITHUB_DISPATCH_TOKEN`, `APP_BASE_URL`
  - `SEOUL = 'Asia/Seoul'`, `seoulDate(iso: string): string`(`YYYY-MM-DD`), `seoulWeekRange(now: Date): { start: string; end: string }`(월~일), `seoulMonthKey(iso: string): string`(`YYYY-MM`), `seoulDateTimeToIso(date: string, time: string): string`
  - `useFirestoreQuery<T>(key: QueryKey, subscribe: (onData: (data: T) => void, onError: (e: Error) => void) => () => void): UseQueryResult<T>` — effect에서 구독하고 `queryClient.setQueryData(key, data)`로 넣는다. `staleTime: Infinity`, `queryFn`은 첫 데이터가 올 때까지 기다리는 promise다. 언마운트 시 구독을 끊는다.
  - `Providers({ children })` — `QueryClientProvider`, jotai `Provider`

- [ ] **Step 1: 도구를 설정한다.** `mise.toml`에 `node = "22"`, `pnpm = "<설치 시점 최신 10.x>"`. `pnpm create next-app`(TypeScript, App Router, `src` 없이 루트 `app/`, ESLint 없이)으로 만든 뒤 Interfaces와 Tech Stack의 패키지를 추가한다. `src/app/`이 FSD 계층이므로 Next.js가 루트 `app/`을 라우트로 쓰는지 `pnpm build`로 확인한다. `biome.json`은 recommended 규칙과 a11y 규칙을 켜고 포맷터를 쓴다. `steiger.config.ts`는 `@feature-sliced/steiger-plugin`의 recommended 설정이다. `lefthook.yml` pre-commit: `pnpm biome check --staged`, `pnpm typecheck`. `package.json` 스크립트: `dev`, `build`, `lint`(`biome check . && steiger src`), `typecheck`, `test`(`vitest run`), `test:rules`(Task 2), `test:e2e`(Task 13). shadcn/ui를 Tailwind v4로 초기화하고 컴포넌트를 `src/shared/ui`에 받는다(`components.json`의 alias를 `@/shared/ui`로).
- [ ] **Step 2: 실패하는 테스트를 쓴다.**

```ts
test('서울 기준 주는 월요일에 시작한다', () => {
  // 2026-11-30(월) 01:00 KST = 2026-11-29T16:00Z
  expect(seoulWeekRange(new Date('2026-11-29T16:00:00Z'))).toEqual({ start: '2026-11-30', end: '2026-12-06' });
});
test('UTC 자정 직전도 서울 날짜로 바꾼다', () => {
  expect(seoulDate('2026-11-30T15:30:00Z')).toBe('2026-12-01');
});
test('robots는 전체 크롤링을 막는다', () => {
  expect(robots()).toEqual({ rules: { userAgent: '*', disallow: '/' } });
});
test('useFirestoreQuery는 구독 데이터를 캐시에 넣고 언마운트 시 끊는다', async () => {
  const unsub = vi.fn();
  let push!: (v: number) => void;
  const { result, unmount } = renderHook(() => useFirestoreQuery(['n'], (onData) => { push = onData; return unsub; }), { wrapper });
  act(() => push(1));
  await waitFor(() => expect(result.current.data).toBe(1));
  act(() => push(2));
  await waitFor(() => expect(result.current.data).toBe(2));
  unmount();
  expect(unsub).toHaveBeenCalledOnce();
});
```

- [ ] **Step 3: `pnpm test` → FAIL 확인**
- [ ] **Step 4: Interfaces를 구현한다.** `app/layout.tsx`는 `<html lang="ko">`, `metadata.robots = { index: false, follow: false }`, `Providers`로 감싼다.
- [ ] **Step 5: `pnpm test && pnpm typecheck && pnpm lint && pnpm build` → PASS 확인**
- [ ] **Step 6: `ci.yml`을 만든다.** push·PR에서 mise로 도구를 설치하고 `pnpm install --frozen-lockfile`, `lint`, `typecheck`, `test`, `test:rules`, `test:e2e`를 돌린다. 에뮬레이터용 Java를 설치한다.
- [ ] **Step 7: 커밋** `chore(app): 프로젝트 뼈대와 공용 계층 추가`

---

### Task 2: 엔티티 스키마, Firebase 연결, 로그인

**Files:**
- Create: `src/entities/{event,meeting,task,post,settings,style-sample}/model/schema.ts`와 각 `index.ts`, `src/entities/test-factories.ts`, `src/shared/lib/firebase/client.ts`, `src/shared/lib/firebase/admin.server.ts`, `src/features/auth/`(`ui/login-form.tsx`, `ui/auth-gate.tsx`, `model/use-operator.ts`, `api/verify-operator.server.ts`), `src/views/login/`, `app/login/page.tsx`, `app/(operator)/layout.tsx`, `src/widgets/app-header/`, `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `scripts/seed-settings.ts`
- Test: `src/entities/post/model/schema.test.ts`, `tests/rules/firestore.rules.test.ts`, `src/features/auth/api/verify-operator.server.test.ts`, `src/widgets/app-header/ui/app-header.test.tsx`

**Interfaces:**
- Produces (각 엔티티 `index.ts`에서 zod 스키마와 `z.infer` 타입을 공개):
  - `entities/event`: `PUBLIC_FIELD_KEYS = ['name','date','startTime','venue','signupUrl','topic','goals','audience','capacity','program','speakers'] as const`, `PublicFieldKey`, `PUBLIC_FIELD_LABELS: Record<PublicFieldKey, string>`(「행사명」「날짜」「시작 시각」「장소」「신청 링크」「주제」「목표」「참가 대상」「정원」「프로그램」「연사·세션」), `PublicField = { value: string; confirmed: boolean }`, `Event = { id; title: string; status: 'planning'|'open'|'done'; public: Record<PublicFieldKey, PublicField>; purpose: string; retro: string; surveySummary: string; createdAt: string }`, `EventOps = { budget: string; contacts: string; notes: string }`(경로 `events/{id}/private/ops`)
  - `entities/meeting`: `SECTION_KEYS = ['followUp','newBusiness','memo','nextWeek','todo'] as const`, `SectionKey`, `SECTION_LABELS`(「지난 회의 팔로우업」「새 비즈니스」「메모」「다음주 정해야하는거」「TODO」), `Meeting = { id; eventId: string|null; title: string; heldAt: string; attendees: string[]; status: 'open'|'closed' }`, `Block = { id; section: SectionKey; order: number; text: string; authorEmail: string; updatedAt: number; editingBy: string|null; editingUntil: number|null }`(경로 `meetings/{id}/blocks/{blockId}`)
  - `entities/task`: `Task = { id; title: string; assigneeEmail: string|null; due: string|null; status: 'open'|'done'|'onHold'; eventId: string|null; meetingId: string; carriedFrom: string[] }`
  - `entities/post`: `EVENT_STAGES = ['recruitOpen','speakerCall','deadlineReminder','dayBefore','review'] as const`, `EventStage`, `STAGE_LABELS`(「모집 오픈」「발표자 모집」「마감 리마인드」「전날 안내」「후기」), `PostStatus = 'generating'|'draft'|'needsRecheck'|'approved'|'posted'|'rejected'|'failed'`, `STATUS_LABELS`(「만드는 중」「초안」「재확인 필요」「승인」「게시 완료」「반려」「실패」), `Slide = { title: string; body: string; alt: string }`(저장된 글의 스키마 `postContentSchema`는 구조(3~5장, 문자열 필드)만 보고 빈 값도 읽는다. 빈 제목·본문·alt는 `runChecks`(`findEmptyFields`, `findMissingAlt`)가 문제로 알린다. 비어 있지 않은 값은 생성 결과용 `generatedContentSchema`만 요구한다), `PostContent = { instagram: { slides: Slide[] /* 3~5장 */; caption: string }; threads: { text: string } }`, `Post = { id; kind: 'event'|'news'; eventId: string|null; stage: EventStage|null; status: PostStatus; scheduledAt: string|null; createdAt: string; usedFields: PublicFieldKey[]; content: PostContent|null; sources: string[]; issues: string[]; publishedUrls: { instagram?: string; threads?: string }; operatorMemo: string; error: string|null }`
  - `entities/settings`: `Settings = { allowlist: string[]; bannedPhrases: string[]; newsDomains: string[]; monthlyCapUsd: number /* 기본 100 */ }`(경로 `config/settings`)
  - `entities/style-sample`: `StyleSample = { id; channel: 'instagram'|'threads'; text: string }`
  - `db`, `auth`(client.ts, `NEXT_PUBLIC_USE_EMULATORS=1`이면 에뮬레이터 연결), `adminDb()`, `adminAuth()`(admin.server.ts)
  - `verifyOperator(req: Request, deps?): Promise<{ email: string }>` — Bearer ID 토큰 검증. 토큰 없음·무효는 `OperatorError(401)`, 허용 목록 밖은 `OperatorError(403)`
  - `useOperator(): { status: 'loading' } | { status: 'signedOut' } | { status: 'denied' } | { status: 'ok'; email: string; getIdToken(): Promise<string> }`
  - `AuthGate` — `ok`가 아니면 `/login`으로 보낸다. `denied`면 로그아웃하고 로그인 화면에 「운영진 계정으로 로그인해 주세요」를 보여준다.
  - `AppHeader` — `header` 안에 사이트 이름과 `nav`(행사, 캘린더, 설정, 로그아웃). 현재 위치 링크에 `aria-current="page"`.

- [ ] **Step 1: 실패하는 스키마 테스트를 쓴다.** `PostContent`가 슬라이드 2장·6장을 거부하고 3장을 허용하는지, `alt`가 빈 문자열이면 거부하는지, `Settings.parse({ allowlist: [], bannedPhrases: [], newsDomains: [] }).monthlyCapUsd === 100`인지 검사한다.
- [ ] **Step 2: FAIL 확인 → 스키마 구현 → PASS 확인.** `test-factories.ts`에 `makeEvent(publicOverrides?, rest?)`, `makeBlock`, `makeTask`, `makePost`, `sampleContent()`를 둔다. 이후 Task가 재사용한다.
- [ ] **Step 3: 실패하는 rules 테스트를 쓴다.** `config/settings`에 `allowlist: ['a@gdg.dev']`를 심는다.

```ts
test('허용 목록의 인증된 사용자는 events를 읽고 쓴다', async () => {
  const db = env.authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(db, 'events/e1'), { title: 't' }));
});
test('허용 목록에 없는 사용자는 아무것도 읽지 못한다', async () => {
  const db = env.authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true }).firestore();
  await assertFails(getDoc(doc(db, 'events/e1')));
  await assertFails(getDoc(doc(db, 'config/settings')));
});
test('이메일 미인증 사용자는 거부된다', async () => {
  const db = env.authenticatedContext('u3', { email: 'a@gdg.dev', email_verified: false }).firestore();
  await assertFails(getDoc(doc(db, 'events/e1')));
});
test('비로그인 사용자는 거부된다', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'events/e1')));
});
```

- [ ] **Step 4: `pnpm test:rules` → FAIL 확인.** `test:rules`는 `firebase emulators:exec --only firestore "vitest run tests/rules"`다.
- [ ] **Step 5: `firestore.rules`를 구현한다.** 모든 경로에 `isOperator()` 하나: `request.auth != null && request.auth.token.email_verified == true && request.auth.token.email in get(/databases/$(database)/documents/config/settings).data.allowlist`. → PASS 확인
- [ ] **Step 6: `verifyOperator` 테스트(401, 403, 성공)를 쓰고, `verifyIdToken`과 설정 읽기를 주입 가능한 의존성으로 받아 구현한 뒤 PASS를 확인한다.**
- [ ] **Step 7: `AppHeader` 테스트를 쓴다.** `getByRole('banner')`, `getByRole('navigation')`이 있고, 현재 경로 링크에 `aria-current="page"`가 있는지 검사한다. → 구현 → PASS
- [ ] **Step 8: 로그인 화면과 보호 레이아웃을 만든다.** 로그인 화면은 `main` 안에 `h1`「GDG 부산 편집실」과 「Google 계정으로 로그인」 버튼, `metadata`에 `title`·`description`. `signInWithPopup(GoogleAuthProvider)`를 쓴다. 거부 안내는 `role="alert"`다.
- [ ] **Step 9: `scripts/seed-settings.ts`를 만든다.** `SEED_ALLOWLIST`(쉼표 구분)로 `config/settings`를 만든다. 이미 있으면 덮지 않는다. 기본 `bannedPhrases`는 `DEFAULT_BANNED_PHRASES`(Task 7), `newsDomains`는 `DEFAULT_NEWS_DOMAINS`(Task 9)를 쓴다. 두 Task 전에는 빈 배열로 두고 해당 Task에서 연결한다.
- [ ] **Step 10: 커밋** `feat(auth): 엔티티 스키마와 운영진 로그인 추가`

---

### Task 3: 행사 화면과 공개 정보 재확인

**Files:**
- Create: `src/entities/event/model/public-info.ts`, `src/entities/event/api/event-repo.ts`, `src/entities/post/model/recheck.ts`, `src/features/edit-event/`(`model/save-event.ts`, `ui/event-form.tsx`), `src/widgets/event-detail/`, `src/views/events-list/`, `src/views/event-detail/`, `app/(operator)/events/page.tsx`, `app/(operator)/events/[id]/page.tsx`
- Test: `src/entities/event/model/public-info.test.ts`, `src/entities/post/model/recheck.test.ts`, `src/features/edit-event/ui/event-form.test.tsx`

**Interfaces:**
- Consumes: Task 2 엔티티, `useFirestoreQuery`(Task 1)
- Produces:
  - `confirmedPublicInfo(event: Event): Partial<Record<PublicFieldKey, string>>` — `confirmed`이고 값이 비어 있지 않은 항목만
  - `changedConfirmedKeys(prev: Event, next: Event): PublicFieldKey[]` — 이전이나 이후 중 한쪽이라도 확정이었고, 값이나 확정 여부가 바뀐 키
  - `postsNeedingRecheck(posts: Post[], changed: PublicFieldKey[]): string[]` — 상태가 `draft`·`approved`·`needsRecheck`이고 `usedFields`가 `changed`와 겹치는 글 id
  - `event-repo.ts`: `subscribeEvents(onData, onError)`, `subscribeEvent(id, ...)`, `getEventOps(id)`, `createEvent(title)`
  - `saveEvent(prev: Event, next: Event, ops?: EventOps): Promise<void>` — 한 batch로 행사·운영 정보를 저장하고 재확인 대상 글을 `needsRecheck`로 바꾼다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('확정되지 않은 값은 공개 정보에서 빠진다', () => {
  const e = makeEvent({ date: { value: '2026-11-21', confirmed: true }, venue: { value: '엘리스랩', confirmed: false } });
  expect(confirmedPublicInfo(e)).toEqual({ date: '2026-11-21' });
});
test('확정된 날짜가 바뀌면 그 날짜를 쓴 승인 글이 재확인 대상이 된다', () => {
  const posts = [
    makePost({ id: 'p1', status: 'approved', usedFields: ['date'] }),
    makePost({ id: 'p2', status: 'posted', usedFields: ['date'] }),
    makePost({ id: 'p3', status: 'draft', usedFields: ['venue'] }),
  ];
  expect(postsNeedingRecheck(posts, ['date'])).toEqual(['p1']);
});
test('확정을 해제해도 바뀐 키로 본다', () => {
  const prev = makeEvent({ date: { value: '2026-11-21', confirmed: true } });
  const next = makeEvent({ date: { value: '2026-11-21', confirmed: false } });
  expect(changedConfirmedKeys(prev, next)).toEqual(['date']);
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인**
- [ ] **Step 3: `EventForm` 컴포넌트 테스트를 쓴다.** 모든 공개 정보 입력이 `getByLabelText(PUBLIC_FIELD_LABELS[key])`로 찾아지고, 각 항목의 「공개 확정」 체크박스가 `getByRole('checkbox', { name: '날짜 공개 확정' })`처럼 이름을 가지며, 신청 링크에 `https://`가 아닌 값을 넣고 저장하면 오류 문구가 `aria-describedby`로 연결되는지 검사한다.
- [ ] **Step 4: FAIL 확인 → react-hook-form + zod resolver로 구현 → PASS 확인**
- [ ] **Step 5: 화면을 만든다.** 행사 목록은 `h1`「행사」와 `ul` 목록, 「새 행사」 버튼. 행사 상세는 `h1`에 행사 제목, `section`마다 `h2`: 「공개 정보」「행사 목적」「운영 정보」(「SNS 글에 쓰지 않습니다」 안내), 「회고」「만족도 요약」「회의」「게시글」. 저장은 `saveEvent`를 쓰고, 재확인으로 바뀐 글 수를 `aria-live` 영역에 알린다(「게시글 2건이 재확인 필요로 바뀌었습니다」).
- [ ] **Step 6: 커밋** `feat(events): 행사 화면과 공개 정보 재확인 추가`

---

### Task 4: 회의록 동시 편집과 할 일 이월

**Files:**
- Create: `src/entities/meeting/model/lock.ts`, `src/entities/meeting/api/meeting-repo.ts`, `src/entities/task/model/carry-over.ts`, `src/entities/task/api/task-repo.ts`, `src/features/edit-meeting/`(`model/block-editing.ts`, `model/editing-atoms.ts`, `ui/block-editor.tsx`, `ui/task-follow-up.tsx`), `src/widgets/meeting-board/`, `src/views/meeting/`, `src/views/meeting-new/`, `app/(operator)/meetings/[id]/page.tsx`, `app/(operator)/meetings/new/page.tsx`
- Test: `src/entities/meeting/model/lock.test.ts`, `src/entities/task/model/carry-over.test.ts`, `src/features/edit-meeting/ui/block-editor.test.tsx`

**Interfaces:**
- Consumes: Task 2 엔티티, `useFirestoreQuery`(Task 1)
- Produces:
  - `LOCK_MS = 30_000`, `canEditBlock(block: Block, email: string, now: number): boolean` — `editingBy`가 없거나, 본인이거나, `editingUntil < now`이면 참
  - `carryOverTasks(tasks: Task[], eventId: string|null): Task[]` — 같은 `eventId`(일반 회의는 `null`끼리)이고 `status === 'open'`, `due` 오름차순(없으면 뒤)
  - `meeting-repo.ts`: `subscribeMeeting`, `subscribeBlocks`, `createMeeting(input)`, `addBlock(meetingId, section, email)`, `claimBlock(meetingId, blockId, email): Promise<boolean>`(트랜잭션 안에서 `canEditBlock` 확인 후 `editingUntil = now + LOCK_MS`), `saveBlockText(...)`, `releaseBlock(...)`
  - `task-repo.ts`: `subscribeTasks(eventId)`, `createTasks(tasks)`, `setTaskStatus(id, status)`, `carryTask(id, meetingId)`
  - `editingBlockIdAtom`(jotai) — 이 브라우저에서 편집 중인 블록 id
  - `BlockEditor({ meetingId, block, email })` — 잠겼으면 `readOnly` textarea와 「OO님 편집 중」 안내. textarea의 `aria-label`은 「{섹션 이름} 항목」.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('다른 사람이 편집 중인 블록은 고칠 수 없다', () => {
  const b = makeBlock({ editingBy: 'a@gdg.dev', editingUntil: 1_000 + LOCK_MS });
  expect(canEditBlock(b, 'b@gdg.dev', 1_000)).toBe(false);
  expect(canEditBlock(b, 'a@gdg.dev', 1_000)).toBe(true);
});
test('잠금 시간이 지나면 다른 사람도 고칠 수 있다', () => {
  expect(canEditBlock(makeBlock({ editingBy: 'a@gdg.dev', editingUntil: 1_000 }), 'b@gdg.dev', 1_001)).toBe(true);
});
test('같은 행사의 열린 할 일만 기한 순으로 넘어온다', () => {
  const tasks = [
    makeTask({ id: 't1', eventId: 'e1', status: 'open', due: '2026-12-05' }),
    makeTask({ id: 't2', eventId: 'e1', status: 'done' }),
    makeTask({ id: 't3', eventId: 'e2', status: 'open' }),
    makeTask({ id: 't4', eventId: 'e1', status: 'open', due: null }),
    makeTask({ id: 't5', eventId: 'e1', status: 'open', due: '2026-12-01' }),
  ];
  expect(carryOverTasks(tasks, 'e1').map(t => t.id)).toEqual(['t5', 't1', 't4']);
});
test('잠긴 블록은 읽기 전용이고 편집자를 알린다', () => {
  render(<BlockEditor meetingId="m1" email="b@gdg.dev" block={makeBlock({ section: 'memo', editingBy: 'a@gdg.dev', editingUntil: Date.now() + LOCK_MS })} />);
  expect(screen.getByRole('textbox', { name: '메모 항목' })).toHaveAttribute('readonly');
  expect(screen.getByRole('status')).toHaveTextContent('a@gdg.dev님 편집 중');
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** 편집 중 안내는 `role="status"`(암묵적 `aria-live="polite"`)다. 표시 이름은 참석자 목록이 이름을 가지면 이름, 없으면 이메일이다.
- [ ] **Step 3: 회의록 화면을 만든다.** `h1`에 회의 제목, `time` 요소로 일시, 섹션마다 `section`과 `h2`. 「지난 회의 팔로우업」에는 `carryOverTasks` 결과를 `ul`로 보여주고 할 일마다 「완료」「보류」「다음으로 넘기기」 버튼(접근 이름에 할 일 제목 포함)을 둔다. 블록에 포커스가 가면 `claimBlock`, 입력 중에는 10초마다 갱신, 저장은 500ms debounce, 포커스가 나가면 `releaseBlock`. 「항목 추가」 버튼은 섹션마다 있다. 새 회의 화면은 행사(또는 「일반 회의」) 선택, 제목, 일시, 참석자 체크박스로 만든다.
- [ ] **Step 4: 에뮬레이터에서 다른 계정의 브라우저 두 개로 같은 회의록을 열어, 한쪽 입력이 다른 쪽에 실시간으로 보이고 편집 중인 블록이 다른 쪽에서 잠기는지 확인한다.**
- [ ] **Step 5: 커밋** `feat(meetings): 회의록 동시 편집과 할 일 이월 추가`

---

### Task 5: Claude 호출, 사용량 기록, 월 한도

**Files:**
- Create: `src/shared/lib/claude/client.server.ts`, `src/shared/lib/claude/usage.ts`, `src/shared/lib/claude/budget.ts`, `src/shared/lib/claude/usage-repo.server.ts`, `src/shared/lib/claude/index.ts`
- Test: `src/shared/lib/claude/usage.test.ts`, `src/shared/lib/claude/budget.test.ts`, `src/shared/lib/claude/client.server.test.ts`

**Interfaces:**
- Consumes: `seoulMonthKey`(Task 1), `adminDb()`(Task 2)
- Produces:
  - `UsageKind = 'extract'|'eventPost'|'news'`, `UsageLog = { id; at: string; kind: UsageKind; inputTokens: number; outputTokens: number; webSearches: number; costUsd: number }`(컬렉션 `usageLogs`)
  - `PRICE = { inputPerMTok: 4, outputPerMTok: 20, webSearchPerRequest: <공식 가격표에서 확인한 값> }`, `costUsd(u: { inputTokens: number; outputTokens: number; webSearches: number }): number`
  - `monthSpentUsd(logs: UsageLog[], now: Date): number` — 서울 기준 이번 달만 합산
  - `canRun(kind: UsageKind, spentUsd: number, capUsd: number): boolean` — `news`는 `spent < cap * 0.8`, 그 외는 `spent < cap`
  - `ClaudeRefusalError`, `ClaudeFormatError`, `BudgetExceededError`
  - `interface ClaudeCaller { structured<T>(opts: { kind: UsageKind; system: string; prompt: string; schema: z.ZodType<T>; effort: 'medium'|'high'; tools?: Anthropic.Messages.ToolUnion[] }): Promise<T> }`
  - `createClaudeCaller(deps: { anthropic: Anthropic; recordUsage(log: Omit<UsageLog,'id'>): Promise<void>; getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }> }): ClaudeCaller`
  - `defaultClaudeCaller(): ClaudeCaller`(usage-repo.server.ts에서 Firestore에 연결)

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('비용은 입력·출력 토큰 단가로 계산한다', () => {
  expect(costUsd({ inputTokens: 1_000_000, outputTokens: 100_000, webSearches: 0 })).toBeCloseTo(6);
});
test('한도 80%를 넘으면 소식 글만 멈춘다', () => {
  expect(canRun('news', 80, 100)).toBe(false);
  expect(canRun('eventPost', 80, 100)).toBe(true);
  expect(canRun('eventPost', 100, 100)).toBe(false);
});
test('이번 달은 서울 시간 기준이다', () => {
  const logs = [makeUsage({ at: '2026-11-30T15:30:00Z', costUsd: 1 }), makeUsage({ at: '2026-11-30T14:00:00Z', costUsd: 2 })];
  expect(monthSpentUsd(logs, new Date('2026-12-01T03:00:00Z'))).toBe(1);
});
test('거부 응답이면 ClaudeRefusalError를 던지고 사용량은 기록한다', async () => {
  const fake = fakeAnthropic({ stop_reason: 'refusal', usage: { input_tokens: 10, output_tokens: 0 } });
  const record = vi.fn();
  const caller = createClaudeCaller({ anthropic: fake, recordUsage: record, getSpentAndCap: async () => ({ spentUsd: 0, capUsd: 100 }) });
  await expect(caller.structured({ kind: 'news', system: 's', prompt: 'p', schema: z.object({}), effort: 'high' })).rejects.toBeInstanceOf(ClaudeRefusalError);
  expect(record).toHaveBeenCalledOnce();
});
test('한도를 넘으면 API를 부르지 않는다', async () => {
  const fake = fakeAnthropic({});
  const caller = createClaudeCaller({ anthropic: fake, recordUsage: vi.fn(), getSpentAndCap: async () => ({ spentUsd: 85, capUsd: 100 }) });
  await expect(caller.structured({ kind: 'news', system: 's', prompt: 'p', schema: z.object({}), effort: 'high' })).rejects.toBeInstanceOf(BudgetExceededError);
  expect(fake.calls).toBe(0);
});
```

- [ ] **Step 2: FAIL 확인**
- [ ] **Step 3: `usage.ts`, `budget.ts`를 구현한다.** `webSearchPerRequest`는 Anthropic 공식 가격표에서 확인해 넣고 출처 URL을 주석으로 남긴다.
- [ ] **Step 4: `client.server.ts`를 구현한다.** 설치된 SDK로 `client.beta.messages.parse`가 `output_config.format: zodOutputFormat(schema)`와 `fallbacks: "default"`(beta `server-side-fallback-2026-07-01`)를 함께 받는지 확인한다. 받지 않으면 `fallbacks`를 빼고 거부를 `ClaudeRefusalError`로 처리한다. `parsed_output`이 `null`이면 `ClaudeFormatError`다. `max_tokens: 16000`. 서버 도구를 쓸 때는 `stop_reason: 'pause_turn'`이면 응답을 이어 붙여 다시 요청한다. 사용량은 `usage.input_tokens`, `usage.output_tokens`, `usage.server_tool_use?.web_search_requests`로 기록한다.
- [ ] **Step 5: `pnpm test src/shared/lib/claude` → PASS 확인**
- [ ] **Step 6: 커밋** `feat(claude): Claude 호출과 월 사용 한도 추가`

---

### Task 6: 회의 정리(결정·할 일 추출)

**Files:**
- Create: `src/features/extract-meeting/`(`api/extract-meeting.server.ts`, `api/extract-client.ts`, `ui/extraction-panel.tsx`), `app/api/meetings/[id]/extract/route.ts`
- Test: `src/features/extract-meeting/api/extract-meeting.server.test.ts`, `app/api/meetings/[id]/extract/route.test.ts`, `src/features/extract-meeting/ui/extraction-panel.test.tsx`

**Interfaces:**
- Consumes: `ClaudeCaller`(Task 5), `verifyOperator`(Task 2), `Block`, `PUBLIC_FIELD_KEYS`(Task 2), `createTasks`(Task 4), `saveEvent`(Task 3)
- Produces:
  - `Extraction = { decisions: string[]; tasks: { title: string; assigneeEmail: string|null; due: string|null }[]; undecided: string[]; eventFieldProposals: { key: PublicFieldKey; value: string; evidence: string }[] }`
  - `extractMeeting(caller: ClaudeCaller, input: { blocks: Block[]; attendees: { email: string; name: string }[]; today: string }): Promise<Extraction>` — `kind: 'extract'`, `effort: 'medium'`. 상대 기한(「다음주 금요일」)은 `today` 기준 `YYYY-MM-DD`로 바꾼다. 담당자는 참석자 이메일 중에서만 고른다.
  - `POST /api/meetings/[id]/extract` → `200 Extraction`. 저장하지 않는다.
  - `useExtractMeeting(meetingId)` — TanStack Query `useMutation`, `getIdToken()`을 Bearer로 보낸다.
  - `ExtractionPanel({ meetingId, eventId })` — 결과를 `fieldset`·`legend`로 묶은 체크박스 목록으로 보여주고 선택한 것만 저장한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** (a) 가짜 `ClaudeCaller`가 참석자에 없는 `assigneeEmail`을 주면 `null`로 바뀐다. (b) 라우트는 토큰 없이 401, 정상 요청이면 `Extraction`. (c) 패널은 「할 일」「결정 사항」「미정 항목」「행사 정보 제안」 `fieldset`(`getByRole('group', { name })`)을 갖고, 선택한 할 일만 `createTasks`로 넘긴다.
- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** 스키마의 `key`는 `z.enum(PUBLIC_FIELD_KEYS)`다. 행사 정보 제안은 `saveEvent`로 값만 반영하고 `confirmed`는 바꾸지 않는다. 요청 중에는 버튼을 `aria-busy`로 표시하고 「정리하는 중」을 `role="status"`로 알린다.
- [ ] **Step 3: 회의록 화면에 「회의 정리」 버튼과 패널을 붙인다.**
- [ ] **Step 4: 커밋** `feat(meetings): Claude 회의 정리 추가`

---

### Task 7: 글 품질 검사와 생성 파이프라인

**Files:**
- Create: `src/features/generate-post/model/checks.ts`, `src/features/generate-post/model/prompts.ts`, `src/features/generate-post/api/pipeline.server.ts`
- Test: `src/features/generate-post/model/checks.test.ts`, `src/features/generate-post/api/pipeline.server.test.ts`

**Interfaces:**
- Consumes: `ClaudeCaller`(Task 5), `PostContent`, `StyleSample`, `PublicFieldKey`(Task 2)
- Produces:
  - `DEFAULT_BANNED_PHRASES: string[]` — 최소 `결론적으로`, `이를 통해`, `정리하자면`, `시사하는 바가 크다`, `할 때입니다`, `중요한 것은`, `핵심은`, `에 있어서`, `게임 체인저`, `혁신적인`, `놀라운`
  - 카드 글자 수 제한(제목 40자, 본문 180자·두 문단)은 `findLengthIssues(c): string[]`에만 둔다. 생성 결과 전용 `generatedContentSchema`(Task 2의 `entities/post`)는 비어 있지 않은 값과 3~5장만 요구하고 길이로 거부하지 않는다. 스키마 오류는 다시 시도 없이 생성 작업을 실패시키기 때문이다. `findLengthIssues`는 `runChecks`에 들어가 생성 결과가 넘치면 다시 쓰기 단계에 문제로 넘기고, 편집으로 넘친 글은 승인 전에 문제로 보이게 한다. 저장된 글은 제한을 넘어도 읽힌다. 프롬프트(`prompts.ts`)에도 같은 값을 적는다.
  - `allText(c: PostContent): string` — 슬라이드 제목·본문, 캡션, 스레드 본문을 이은 문자열(`alt` 제외)
  - `findBannedPhrases(text: string, phrases: string[]): string[]`
  - `findFactMismatches(text: string, info: Partial<Record<PublicFieldKey,string>>, allowedUrls: string[]): string[]` — 본문의 `M월 D일`·`M/D`·`YYYY-MM-DD` 날짜가 `info.date`와 다르면 문제, 본문 URL이 `info.signupUrl`과 `allowedUrls` 어디에도 없으면 문제
  - `findUnbackedFirstPerson(text: string, operatorMemo: string): string[]` — 메모가 비어 있는데 `해봤`, `써봤`, `만들어봤`, `직접 해`, `돌려봤`가 있으면 문제
  - `findMissingAlt(c: PostContent): string[]` — `alt`가 슬라이드 제목과 똑같거나 10자 미만이면 문제
  - `runChecks(c: PostContent, ctx: { info; sources: string[]; operatorMemo: string; bannedPhrases: string[] }): string[]` — 위 검사 결과를 모은 목록
  - `GenerateInput = { kind: 'event'|'news'; stageOrTopic: string; material: string; info: Partial<Record<PublicFieldKey,string>>; sources: string[]; operatorMemo: string; styleSamples: StyleSample[]; bannedPhrases: string[] }`
  - `generatePost(caller: ClaudeCaller, input: GenerateInput): Promise<{ content: PostContent; issues: string[] }>`

- [ ] **Step 1: 실패하는 검사 테스트를 쓴다.**

```ts
test('확정 날짜와 다른 날짜를 찾는다', () => {
  expect(findFactMismatches('11월 22일 엘리스랩에서 만나요', { date: '2026-11-21' }, [])).toHaveLength(1);
  expect(findFactMismatches('11월 21일 엘리스랩에서 만나요', { date: '2026-11-21' }, [])).toEqual([]);
});
test('허용되지 않은 링크를 찾는다', () => {
  const info = { signupUrl: 'https://ticketa.co/e/abc' };
  expect(findFactMismatches('신청: https://ticketa.co/e/abc', info, [])).toEqual([]);
  expect(findFactMismatches('자세히: https://example.com/x', info, [])).toHaveLength(1);
});
test('운영진 메모 없이 쓴 경험담을 찾는다', () => {
  expect(findUnbackedFirstPerson('직접 써봤는데 빠릅니다', '')).toHaveLength(1);
  expect(findUnbackedFirstPerson('직접 써봤는데 빠릅니다', '준호: 써봤더니 빠름')).toEqual([]);
});
test('금지 표현을 찾는다', () => {
  expect(findBannedPhrases('결론적으로 좋습니다', DEFAULT_BANNED_PHRASES)).toEqual(['결론적으로']);
});
test('제목을 그대로 쓴 대체 텍스트를 찾는다', () => {
  const c = sampleContent();
  c.instagram.slides[0] = { title: 'Builder Day', body: '...', alt: 'Builder Day' };
  expect(findMissingAlt(c)).toHaveLength(1);
});
```

- [ ] **Step 2: FAIL 확인 → `checks.ts` 구현 → PASS 확인**
- [ ] **Step 3: 실패하는 파이프라인 테스트를 쓴다.** 가짜 `ClaudeCaller`가 단계별 응답을 순서대로 돌려준다. (a) 초안 → 자체 검토 → 다시 쓰기로 3번 부르고 검사를 통과하면 `issues: []`. (b) 다시 쓰기 결과에 틀린 날짜가 있으면 문제 목록을 넣어 한 번 더 다시 쓰고, 그래도 남으면 `issues`에 남긴다(총 4번). (c) 프롬프트에 `styleSamples` 본문과 `bannedPhrases`가 들어간다.
- [ ] **Step 4: FAIL 확인 → `prompts.ts`와 `generatePost` 구현 → PASS 확인.** 단계: 초안(`PostContent`) → 자체 검토(`{ problems: string[] }`, 문체 샘플·금지 표현·사실 근거·대체 텍스트 대조) → 다시 쓰기(`PostContent`) → `runChecks` → 필요하면 한 번 더 다시 쓰기. 모든 호출은 `effort: 'high'`. 시스템 프롬프트 규칙: 문체 샘플의 말투를 따른다, 재료에 없는 사실을 쓰지 않는다, 운영진 메모에 없는 1인칭 경험을 쓰지 않는다, 기술 소식은 「무엇이 바뀌었나 → 개발자에게 왜 중요한가 → 이번 주에 해볼 것 하나」 구조와 원문 링크를 지킨다, 카드 `alt`는 카드에 적힌 글과 시각 요소를 화면 낭독기 사용자가 이해하도록 한두 문장으로 쓴다.
- [ ] **Step 5: 커밋** `feat(posts): 글 생성 파이프라인과 품질 검사 추가`

---

### Task 8: 행사 글 생성 작업

**Files:**
- Create: `src/features/generate-post/model/material.ts`, `src/features/generate-post/api/run-generation.server.ts`, `src/features/generate-post/api/request-generation.server.ts`, `src/features/generate-post/api/use-request-generation.ts`, `src/features/generate-post/ui/stage-posts.tsx`, `src/entities/post/api/post-repo.ts`, `app/api/posts/generate/route.ts`, `scripts/run-generation.ts`, `.github/workflows/generate.yml`(`permissions: contents: read`)
- Test: `src/features/generate-post/model/material.test.ts`, `src/features/generate-post/api/run-generation.server.test.ts`, `app/api/posts/generate/route.test.ts`, `src/features/generate-post/ui/stage-posts.test.tsx`

**Interfaces:**
- Consumes: `confirmedPublicInfo`(Task 3), `generatePost`(Task 7), `defaultClaudeCaller`·에러 클래스(Task 5), `verifyOperator`(Task 2)
- Produces:
  - `buildEventMaterial(event: Event, stage: EventStage): { material: string; info: Partial<Record<PublicFieldKey,string>>; usedFields: PublicFieldKey[] }` — `info`는 `confirmedPublicInfo`, `material`은 단계 이름·`purpose`·(`review`일 때만) `retro`·`surveySummary`. `EventOps`는 인자로 받지 않는다.
  - `post-repo.ts`: `subscribePosts(filter: { eventId?: string; month?: string })`, `subscribePost(id)`, `updatePost(id, patch)`
  - `requestGeneration(input: { eventId: string; stage: EventStage; postId?: string; operatorMemo?: string }, deps): Promise<{ postId: string }>` — 글 ID는 `${eventId}__${stage}`로 고정이다(행사·단계마다 글 하나). `postId`를 주면 이 값과 같아야 하고, 행사가 없거나 다르면 `GenerationTargetError`다. 글 문서를 트랜잭션 안에서 `status: 'generating'`, `generationStartedAt`(ISO)으로 만들거나 바꾸고(기존 `content`는 지우지 않는다) GitHub API `POST /repos/gdg-busan/newsroom/actions/workflows/generate.yml/dispatches`(`ref: 'main'`, `inputs.postId`)를 부른다. `generating`이고 `generationStartedAt`이 35분 이내면 `GenerationConflictError`다. 35분을 넘기거나 시작 시각이 없으면 멈춘 작업(`isStaleGeneration`)으로 보고 다시 요청할 수 있다. dispatch가 실패하면 이전 상태(멈춘 작업이었으면 `failed`)로 되돌리고 `error`를 남긴다.
  - `POST /api/posts/generate` → `202 { postId }`. 오류: 401·400(잘못된 요청)·404(행사·글 없음)·409(작업 중)·502(dispatch 실패)
  - 환경 변수: Actions worker는 `FIREBASE_SERVICE_ACCOUNT_JSON`·`ANTHROPIC_API_KEY`만 받는다. `serverEnv()`는 `CARD_SIGNING_SECRET`·`GITHUB_DISPATCH_TOKEN`·`APP_BASE_URL`을 optional로 읽고, 쓰는 쪽은 `env.server.ts`의 `cardSigningSecret()`·`githubDispatchToken()`·`appBaseUrl()`로 받아 없으면 바로 던진다.
  - `runGeneration(postId: string, deps): Promise<void>` — 성공하면 `content`·`issues`·`usedFields`를 쓰고 `status: 'draft'`, `error: null`, `generationStartedAt: null`. 실패하면 기존 `content`를 그대로 두고 `status: 'failed'`, `error`에 사유를 쓴다.
  - `StagePosts({ event })` — 단계별 글 상태와 버튼. 멈춘 작업이면 「작업이 멈춘 것 같습니다. 다시 만들 수 있습니다」를 보이고 버튼을 다시 연다. 메모 입력의 이름은 「{단계} 운영진 메모(선택)」이다.

- [ ] **Step 1: 실패하는 재료 테스트를 쓴다.**

```ts
test('미확정 값은 재료에 없다', () => {
  const e = makeEvent({ date: { value: '2026-11-21', confirmed: true }, venue: { value: '엘리스랩', confirmed: false } }, { purpose: '빌더 경험 공유' });
  const m = buildEventMaterial(e, 'recruitOpen');
  expect(m.info).toEqual({ date: '2026-11-21' });
  expect(m.usedFields).toEqual(['date']);
  expect(m.material).not.toContain('엘리스랩');
});
test('회고와 만족도는 후기 단계에서만 쓴다', () => {
  const e = makeEvent({}, { retro: '쉬는 시간 부족', surveySummary: '평균 4.7' });
  expect(buildEventMaterial(e, 'recruitOpen').material).not.toContain('평균 4.7');
  expect(buildEventMaterial(e, 'review').material).toContain('평균 4.7');
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인**
- [ ] **Step 3: 실패하는 worker 테스트를 쓴다.** (a) 성공하면 `draft`와 `content` 저장. (b) `ClaudeRefusalError`면 기존 `content`가 남고 `status: 'failed'`, `error`가 채워진다. (c) `BudgetExceededError`면 `error`가 「이번 달 Claude 사용 한도에 도달했습니다」다.
- [ ] **Step 4: FAIL 확인 → `runGeneration` 구현 → PASS 확인.** 문체 샘플은 `styleSamples` 컬렉션, 금지 표현은 `config/settings`에서 읽는다. `scripts/run-generation.ts`는 `--postId`를 받아 `runGeneration`을 부르고 실패하면 종료 코드 1을 낸다.
- [ ] **Step 5: 라우트 테스트(401, 202, GitHub dispatch 요청 인자)를 쓰고 구현한 뒤 PASS를 확인한다.**
- [ ] **Step 6: `StagePosts` 테스트를 쓴다.** 단계마다 `h3`(단계 이름)와 상태 글자(`STATUS_LABELS`), 「초안 만들기」 버튼(접근 이름에 단계 이름 포함, 예 「후기 초안 만들기」), 「운영진 메모(선택)」 입력이 있고, 상태가 `generating`으로 바뀌면 `role="status"`에 「후기 글을 만드는 중입니다」, `failed`면 `role="alert"`에 사유가 나타나는지 검사한다. → 구현 → PASS
- [ ] **Step 7: `generate.yml`을 만든다.** `workflow_dispatch`(input `postId`), mise로 도구 설치, `pnpm install --frozen-lockfile`, `pnpm tsx scripts/run-generation.ts --postId "${{ inputs.postId }}"`. secret: `ANTHROPIC_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`. `timeout-minutes: 30`.
- [ ] **Step 8: 행사 상세의 「게시글」 섹션에 `StagePosts`를 붙인다.**
- [ ] **Step 9: 커밋** `feat(posts): 행사 단계별 글 생성 작업 추가`

---

### Task 9: 주간 기술 소식 작업

**Files:**
- Create: `src/features/collect-news/model/skip-week.ts`, `src/features/collect-news/api/collect-news.server.ts`, `src/features/collect-news/api/run-weekly-news.server.ts`, `scripts/weekly-news.ts`, `.github/workflows/weekly-news.yml`
- Test: `src/features/collect-news/model/skip-week.test.ts`, `src/features/collect-news/api/collect-news.server.test.ts`, `src/features/collect-news/api/run-weekly-news.server.test.ts`

**Interfaces:**
- Consumes: `seoulWeekRange`·`seoulDateTimeToIso`(Task 1), `ClaudeCaller`·`canRun`(Task 5), `generatePost`(Task 7), `Post`(Task 2)
- Produces:
  - `shouldSkipNewsWeek(posts: Post[], range: { start: string; end: string }): boolean` — 그 주에 `kind: 'event'`이고 `status`가 `rejected`가 아니며 `scheduledAt`이 그 주 안인 글이 있으면 참
  - `DEFAULT_NEWS_DOMAINS = ['blog.google','developers.googleblog.com','android-developers.googleblog.com','firebase.blog','ai.google.dev','deepmind.google','openai.com','anthropic.com']`
  - `NewsCandidate = { title: string; url: string; publishedAt: string; whatChanged: string; whyItMatters: string; tryThisWeek: string }`
  - `collectNews(caller: ClaudeCaller, opts: { domains: string[]; since: string }): Promise<{ picked: NewsCandidate|null; candidates: NewsCandidate[] }>` — 도구는 `{ type: 'web_search_20260209', name: 'web_search', allowed_domains: domains, max_uses: 8 }`, `{ type: 'web_fetch_20260209', name: 'web_fetch', allowed_domains: domains, max_uses: 6 }`. 고른 URL이 후보에 없거나 도메인(하위 도메인 포함) 밖이거나 `publishedAt`이 `YYYY-MM-DD` 형식이 아니면 응답 형식 오류, `since`보다 앞서거나 내일보다 뒤면 `picked: null`
  - `runWeeklyNews(deps, now: Date): Promise<'skipped-event-week'|'skipped-already-created'|'skipped-budget'|'skipped-no-topic'|'created'>` — 같은 주에 `kind: 'news'` 글이 이미 있으면 `skipped-already-created`. 반려(`rejected`)된 소식 글은 세지 않아 다시 실행하면 새로 고른다. `deps`는 `{ caller, generatePost, loadPosts, loadContext, getSpentAndCap, savePost }`다. feature끼리 import할 수 없어 `generatePost`와 `loadContext`는 `scripts/weekly-news.ts`가 넘긴다. `loadContext`는 `src/features/generate-post/api/load-context.server.ts`의 `loadGenerationContext(db)`(문체 샘플·금지 표현·`newsDomains`)이고 `runGeneration`도 같이 쓴다. 설정 값이 없거나 빈 배열이면 `DEFAULT_BANNED_PHRASES`·`DEFAULT_NEWS_DOMAINS`로 대체한다. `DEFAULT_NEWS_DOMAINS`는 `@/entities/settings`에 둔다. 만들면 `kind: 'news'`, `status: 'draft'`, `scheduledAt`은 그 주 목요일 12:00(서울), `sources: [picked.url]`

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('행사 글이 잡힌 주는 건너뛴다', () => {
  const posts = [makePost({ kind: 'event', status: 'approved', scheduledAt: '2026-12-02T03:00:00Z' })];
  expect(shouldSkipNewsWeek(posts, { start: '2026-11-30', end: '2026-12-06' })).toBe(true);
});
test('반려된 행사 글은 건너뛰기 이유가 아니다', () => {
  const posts = [makePost({ kind: 'event', status: 'rejected', scheduledAt: '2026-12-02T03:00:00Z' })];
  expect(shouldSkipNewsWeek(posts, { start: '2026-11-30', end: '2026-12-06' })).toBe(false);
});
test('후보에 없는 URL을 고르면 버린다', async () => {
  const caller = fakeCaller([{ candidates: [cand('https://blog.google/a')], pickedUrl: 'https://blog.google/zzz' }]);
  expect((await collectNews(caller, { domains: ['blog.google'], since: '2026-11-23' })).picked).toBeNull();
});
test('한도 80%를 넘으면 소식 글을 만들지 않는다', async () => {
  expect(await runWeeklyNews(fakeDeps({ spentUsd: 81, capUsd: 100 }), new Date('2026-11-30T00:00:00Z'))).toBe('skipped-budget');
});
test('만든 소식 글은 그 주 목요일 정오(서울)에 잡힌다', async () => {
  const deps = fakeDeps({ spentUsd: 0, capUsd: 100, picked: cand('https://blog.google/a') });
  await runWeeklyNews(deps, new Date('2026-11-30T00:00:00Z'));
  expect(deps.saved[0].scheduledAt).toBe('2026-12-03T03:00:00.000Z');
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** `runWeeklyNews` 순서: 건너뛰기 판정 → 한도 확인 → 수집 → `generatePost`(`kind: 'news'`, `info: {}`, `sources: [picked.url]`) → 저장.
- [ ] **Step 3: `weekly-news.yml`을 만든다.** `schedule: cron '0 0 * * 1'`(월요일 09:00 서울), `workflow_dispatch`, secret은 Task 8과 같다. `timeout-minutes: 30`. 스크립트는 결과 문자열을 출력한다.
- [ ] **Step 4: 커밋** `feat(news): 주간 기술 소식 작업 추가`

---

### Task 10: 카드 이미지와 글 미리보기

**Files:**
- Create: `src/shared/lib/cards/sign.server.ts`, `src/entities/post/ui/card-template.tsx`, `src/widgets/post-preview/`, `app/api/cards/[postId]/[slide]/route.tsx`, `src/entities/post/api/render-card.server.tsx`, `src/entities/post/ui/card-logo.tsx`, `public/fonts/{SourceHanSerifKR-Bold.otf,Pretendard-Regular.otf,GoogleSansCode-Regular.ttf}`와 각 `LICENSE-*.txt`
- Test: `src/shared/lib/cards/sign.server.test.ts`, `app/api/cards/[postId]/[slide]/route.test.ts`, `src/widgets/post-preview/ui/post-preview.test.tsx`

**Interfaces:**
- Consumes: `Post`, `Slide`(Task 2), `adminDb()`(Task 2), `serverEnv`(Task 1)
- Produces:
  - `signCard(postId: string, slide: number, secret: string): string`, `verifyCard(postId: string, slide: number, sig: string, secret: string): boolean` — HMAC-SHA256, `timingSafeEqual`
  - `cardUrl(postId: string, slide: number): string` — `${APP_BASE_URL}/api/cards/${postId}/${slide}?sig=...`
  - `GET /api/cards/[postId]/[slide]?sig=` → 1080×1350 **JPEG**(`next/og` `ImageResponse`로 그린 PNG를 `sharp`로 품질 90 JPEG로 바꾼다. Instagram 게시 API는 JPEG만 받는다). `Content-Type: image/jpeg`. 서명이 틀리면 403, 슬라이드 번호가 범위 밖이면 404
  - `CardTemplate({ slide, index, total })` — 고정 레이아웃: 「GDG Busan」 표기, 제목, 본문, `index/total`. 배경과 글자 대비 4.5:1 이상
  - `PostPreview({ post, cardUrls }: { post: Post; cardUrls: string[] })` — 카드 목록(`ul`), 이미지 `alt`는 `slide.alt`, 카드마다 「N번 카드 이미지 받기」 링크(`download`), 「대체 텍스트 복사」, 캡션·스레드 본문 「복사」 버튼. 복사 결과는 `role="status"`로 알린다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 서명 왕복이 참, 다른 슬라이드 번호로 검증하면 거짓, 라우트가 서명 없이 403, 범위 밖 슬라이드 404, `PostPreview`의 모든 `img`가 `slide.alt`를 `alt`로 갖고 다운로드 링크 이름에 카드 번호가 있는지 검사한다.
- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** `cardUrl`은 글 상세의 서버 컴포넌트에서 만들어 `PostPreview`에 넘긴다. 카드 글꼴은 Satori가 가변 글꼴을 읽지 못해 정적 파일을 쓴다: Source Han Serif KR Bold(Adobe 2.003R), Pretendard Regular(공식 1.3.9), Google Sans Code Regular(google/fonts의 가변 파일을 `fonttools varLib.instancer wght=400`으로 고정). 모두 OFL이고 라이선스 파일을 함께 커밋한다. 글꼴은 서버 인스턴스마다 한 번 읽고(`outputFileTracingIncludes`로 Vercel 함수에 포함), 라우트는 `runtime = 'nodejs'`로 `sharp`를 쓴다. `Cache-Control`은 `posted`가 아니면 `private, max-age=0, no-store`, 게시 뒤에는 `public, max-age=31536000, immutable`이다. 글 상세(Task 11)의 서버 페이지가 슬라이드 0..4의 `cardUrl`을 만들어 넘기고 `PostPreview`는 앞의 `slides.length`개를 쓴다. 로고는 키트 파일이 들어올 때까지 글자 「GDG Busan」이고 `card-logo.tsx`만 바꾸면 된다. Satori가 `word-break: keep-all`에서 줄바꿈 문자를 공백으로 읽어 제목의 줄바꿈은 공백으로 합치고 본문은 문단마다 따로 그린다. 본문 줄 수는 9줄(문단 간격 포함)로 어림하고(`planBodyLayout`, 한 줄 20자), 예산을 넘는 문단은 남은 줄로 말줄임하고 이후 문단은 버린다. 넘침은 프롬프트의 글자 수 제한과 `runChecks`의 길이 문제(생성 중에는 다시 쓰기, 남으면 승인 전 문제)로 드물게 만든다. 복사 버튼은 클릭 안에서 클립보드 쓰기를 먼저 시작한 뒤 안내를 바꾼다(Safari 사용자 동작).
- [ ] **Step 3: 한글 줄바꿈과 긴 제목이 카드 안에 들어가는지 브라우저로 확인한다.**
- [ ] **Step 4: 커밋** `feat(posts): 카드 이미지와 글 미리보기 추가`

---

### Task 11: 발행 캘린더와 승인

**Files:**
- Create: `src/entities/post/model/transition.ts`, `src/entities/post/model/post-url.ts`, `src/features/review-post/`(`model/review-post.ts`, `ui/post-editor.tsx`, `ui/approval-actions.tsx`), `src/widgets/publish-calendar/`(`model/calendar-atoms.ts`, `model/month-grid.ts`, `ui/publish-calendar.tsx`), `src/views/calendar/`, `src/views/post-detail/`, `app/(operator)/calendar/page.tsx`, `app/(operator)/posts/[id]/page.tsx`
- Test: `src/entities/post/model/transition.test.ts`, `src/widgets/publish-calendar/model/month-grid.test.ts`, `src/widgets/publish-calendar/ui/publish-calendar.test.tsx`, `src/features/review-post/ui/approval-actions.test.tsx`

**Interfaces:**
- Consumes: `Post`, `PostContent`(Task 2), `runChecks`(Task 7), `PostPreview`(Task 10), `subscribePosts`·`updatePost`(Task 8), `seoulDate`(Task 1)
- Produces:
  - `Post.publishMode: 'manual'|'auto'|null`(기본 `null`)와 `Post.checkContext: { info, sources, material }|null`(기본 `null`)를 스키마에 더한다. 글 생성 worker와 주간 소식 작업이 `content`와 함께 `checkContext`를 저장하고, 글 상세의 편집은 이 값(없으면 `{ info: {}, sources: post.sources, material: '' }`)과 현재 운영진 메모·금지 표현으로 `runChecks`를 다시 돌린다.
  - `subscribePosts({ range: { from, to } })`: `scheduledAt`(없으면 `createdAt`)이 `YYYY-MM-DD` 범위에 드는 글을 구독한다. 달력은 `monthQueryRange(month)`(표 범위를 하루씩 넉넉히)를 쓰고 `firestore.indexes.json`에 `scheduledAt`+`createdAt` 색인을 둔다.
  - `Post.updatedAt: string|null`(기본 `null`): 글을 쓰는 모든 곳(승인 화면, 생성 요청·worker, 소식 작업, 행사 재확인)이 쓴 시각을 남긴다. `updatePostIfUnchanged(id, seenUpdatedAt, build)`는 트랜잭션에서 최신 글을 읽어 `updatedAt`이 본 값과 다르면 `StalePostError`(「다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요」)를 던지고, 같으면 `build(최신 글)`의 변경만 쓴다. 승인·취소·반려·게시 기록은 자기가 바꾸는 필드만 쓰고 `PostEditor`는 고치지 않았을 때만 새 내용으로 다시 채운다(고치던 중이면 「최신 내용 불러오기」).
  - `findLengthIssues`는 캡션 2,200자·스레드 본문 500자 초과도 문제로 알린다.
  - `PostAction = { type: 'approve'; scheduledAt: string; publishMode: 'manual'|'auto' } | { type: 'unapprove' } | { type: 'reject' } | { type: 'markPosted'; urls: { instagram?: string; threads?: string } } | { type: 'edit'; content: PostContent; issues: string[] }`
  - `transition(post: Post, action: PostAction): Post` — 허용되지 않은 전이는 `TransitionError`. `approve`는 `draft`·`needsRecheck`에서 `issues`가 비어 있을 때만. `unapprove`는 `approved`→`draft`. `reject`는 `posted`·`generating`이 아닐 때. `markPosted`는 `approved`에서, URL이 하나 이상이고 모두 `isValidPostUrl`일 때. `edit`은 `posted`·`generating`이 아닐 때이고 상태를 `draft`로 바꾸며 `publishMode`를 비운다(`scheduledAt`은 둔다).
  - `isValidPostUrl(channel: 'instagram'|'threads', url: string): boolean` — 인스타는 `https://www.instagram.com/p/` 또는 `/reel/`, 스레드는 `https://www.threads.com/@` 또는 `https://www.threads.net/@`로 시작하고 `/post/`를 포함
  - `monthGrid(month: string /* YYYY-MM */, posts: Post[]): { date: string; inMonth: boolean; posts: Post[] }[][]` — 월요일 시작 주 단위 행, 글은 `scheduledAt`(없으면 `createdAt`)의 서울 날짜에 놓는다.
  - `calendarMonthAtom`(jotai, 기본 이번 달)

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('검사 문제가 남은 글은 승인할 수 없다', () => {
  expect(() => transition(makePost({ status: 'draft', issues: ['날짜 불일치'] }), { type: 'approve', scheduledAt: '2026-12-03T03:00:00Z' })).toThrow(TransitionError);
});
test('승인한 글에 게시 URL을 남기면 게시 완료가 된다', () => {
  const p = transition(makePost({ status: 'approved' }), { type: 'markPosted', urls: { instagram: 'https://www.instagram.com/p/abc/' } });
  expect(p.status).toBe('posted');
});
test('잘못된 게시 URL은 거부한다', () => {
  expect(() => transition(makePost({ status: 'approved' }), { type: 'markPosted', urls: { threads: 'https://example.com' } })).toThrow(TransitionError);
});
test('게시 완료된 글은 고칠 수 없다', () => {
  expect(() => transition(makePost({ status: 'posted' }), { type: 'edit', content: sampleContent(), issues: [] })).toThrow(TransitionError);
});
test('2026년 12월 표는 11월 30일(월)에서 시작한다', () => {
  expect(monthGrid('2026-12', [])[0][0]).toEqual({ date: '2026-11-30', inMonth: false, posts: [] });
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인**
- [ ] **Step 3: 컴포넌트 테스트를 쓴다.** (a) `PublishCalendar`는 `table`과 `caption`(「2026년 12월 발행 일정」), 요일 `th`(`scope="col"`)를 갖고, 날짜 칸의 글 링크 이름에 상태 글자가 들어간다(예 「Builder Day 후기 — 승인」). 「이전 달」「다음 달」 버튼이 `calendarMonthAtom`을 바꾼다. (b) `ApprovalActions`는 `issues`가 있으면 「승인」 버튼이 `aria-disabled`이고 `aria-describedby`로 문제 목록에 연결된다.
- [ ] **Step 4: FAIL 확인 → 구현 → PASS 확인**
- [ ] **Step 5: 글 상세 화면을 만든다.** `h1`에 글 제목(행사명+단계 또는 소식 제목), `section`: 「미리보기」(`PostPreview`), 「편집」(슬라이드 제목·본문·대체 텍스트, 캡션, 스레드 본문. 저장 시 `runChecks`로 `issues`를 다시 계산해 `edit`), 「검사 결과」, 「출처」, 「승인」(예약 일시 입력, 발행 방식 「직접 올리기」「자동 발행」(자동 발행은 Task 17 전까지 비활성), 「승인」「승인 취소」「반려」「다시 만들기」(행사 글만)), 「게시 기록」(인스타·스레드 URL 입력과 「게시 완료로 기록」).
- [ ] **Step 6: 커밋** `feat(posts): 발행 캘린더와 승인 흐름 추가`

---

### Task 12: 설정 화면

**Files:**
- Create: `src/entities/settings/model/allowlist.ts`, `src/entities/style-sample/api/style-sample-repo.ts`, `src/features/manage-settings/ui/`(`allowlist-form.tsx`, `style-samples-form.tsx`, `list-form.tsx`(금지 표현·소식 출처 공용), `phrases-form.tsx`, `domains-form.tsx`, `cap-form.tsx`), `src/features/manage-settings/api/use-settings.ts`
- Modify: `src/entities/settings/api/settings-repo.ts`(Task 17 이후 확장), `src/views/settings/ui/settings-page.tsx`(Task 17의 「Meta 연결」을 마지막 섹션으로 유지). `widgets/settings-panel`은 만들지 않고 view가 조립한다. `app/(operator)/settings/page.tsx`는 Task 17에서 만들어 변경 없음.
- Test: `tests/rules/firestore.rules.test.ts`(설정 쓰기 경로), `src/features/manage-settings/ui/cap-form.test.tsx`, `src/entities/settings/model/allowlist.test.ts`, `src/features/manage-settings/ui/allowlist-form.test.tsx`

**Interfaces:**
- Consumes: `Settings`, `StyleSample`(Task 2), `UsageLog`·`monthSpentUsd`(Task 5)
- Produces:
  - `normalizeAllowlist(input: string): string[]` — 쉼표·줄바꿈으로 나누고 소문자로 바꾸고 공백·중복을 없앤다.
  - `subscribeSettings`·`saveSettingsSection(patch)`(섹션 필드만 병합)·`addToAllowlist`·`removeFromAllowlist`(arrayUnion·arrayRemove라 동시 편집에 안전)·`subscribeStyleSamples`·`addStyleSample`·`deleteStyleSample`
  - `canRemoveFromAllowlist(allowlist: string[], email: string, selfEmail: string): boolean` — 자기 자신이거나 남는 사람이 0명이면 거짓
  - 제한: 문체 샘플 본문 4000자(`STYLE_SAMPLE_MAX_CHARS`)는 등록 폼에서만 막고(저장 스키마는 느슨), 생성 컨텍스트는 4000자로 자르고 형식이 깨진 문서는 건너뛰며 채널마다 `createdAt` 최신 5개. 월 한도 0 초과 1000 이하. 금지 표현 200개·항목당 100자, 소식 출처 100개·호스트명 형식. 두 목록은 섹션 전체 저장(나중 저장이 이김).
  - `firestore.rules`: `config/{doc}`을 별도로 매칭하고 `config/settings` 쓰기는 `allowlist`가 1명 이상이며 작성자 본인(소문자)을 포함해야 한다. 문체 샘플·운영진 삭제는 2단계 확인(「삭제」 → 「정말 삭제」/「취소」, Escape 취소).

- [ ] **Step 1: 실패하는 테스트를 쓴다.** `normalizeAllowlist(' A@x.com, a@x.com\nb@x.com ')` → `['a@x.com','b@x.com']`. 자기 자신 제거는 거짓, 마지막 한 명 제거는 거짓. `AllowlistForm`에서 자기 이메일의 「삭제」 버튼은 `aria-disabled`이고 이유(「본인 계정은 삭제할 수 없습니다」)가 연결된다.
- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인**
- [ ] **Step 3: 설정 화면을 만든다.** `h1`「설정」, `section`마다 `h2`: 「운영진」「문체 샘플」(채널 선택과 본문 붙여넣기, 삭제)「금지 표현」「소식 출처」「Claude 사용량」(월 한도 입력, 이번 달 사용 금액과 작업 종류별 합계 `table`). 폼은 react-hook-form + zod다.
- [ ] **Step 4: 커밋** `feat(settings): 운영 설정 화면 추가`

---

### Task 13: E2E와 접근성 검사

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/fixtures.ts`, `tests/e2e/login.spec.ts`, `tests/e2e/event-to-approval.spec.ts`, `tests/e2e/a11y.spec.ts`, `scripts/seed-emulator.ts`
- Modify: `package.json`(`test:e2e`, `@playwright/test`·`@axe-core/playwright`), `biome.json`(Playwright 린트 규칙은 `tests/e2e`에만), `next.config.ts`(`distDir: process.env.NEXT_DIST_DIR || '.next'`), `tsconfig.json`(`.next/e2e` 타입 경로), `vitest.config.ts`(`tests/e2e/**/*.test.ts`), `.github/workflows/ci.yml`(`e2e` 작업), `src/shared/lib/firebase/client.ts`(`NEXT_PUBLIC_USE_EMULATORS === '1'`일 때만 에뮬레이터 연결), 드러난 앱 문제: `app/(operator)/**/page.tsx`(`title`), `src/widgets/publish-calendar/ui/publish-calendar.tsx`(링크 이름)

**Interfaces:**
- Consumes: 모든 화면(Task 2~12)
- Produces:
  - `test:e2e` = `firebase emulators:exec --only auth,firestore --project demo-newsroom "pnpm exec tsx scripts/seed-emulator.ts && playwright test"`. Java 21이 필요하다.
  - `playwright.config.ts` — `webServer`가 `NEXT_DIST_DIR=.next/e2e`로 `pnpm build && next start -p 3100`을 돌린다. 개발 서버(`.next/dev`)와 배포 빌드(`.next`)를 덮지 않고, 3100에 떠 있는 다른 서버는 쓰지 않는다(`reuseExistingServer: false`). 환경 변수는 `.env.example`·`.env`·`.env.local`·`.env.production`·`.env.production.local`의 키 이름을 모두 빈 값으로 덮은 뒤(`blankEnvKeys`, `tests/e2e/env-keys.ts`, 값은 쓰지 않는다) 에뮬레이터 값(`NEXT_PUBLIC_USE_EMULATORS=1`, 프로젝트 `demo-newsroom`, 실행마다 만든 가짜 서비스 계정 키, 가짜 `CARD_SIGNING_SECRET`)만 넣는다. `.env`의 실제 값은 쓰지 않고, Claude·티켓타코·GitHub 키가 비어 외부 호출은 거부된다. 한 번에 하나씩 돈다(`workers: 1`). 시드를 바꾸는 `event-to-approval.spec`은 다시 시도하지 않는다(`retries: 0`). 테스트 파일은 `*.spec.ts`만 Playwright가 돌린다.
  - `seed-emulator.ts` — `FIRESTORE_EMULATOR_HOST`가 없으면 멈춘다. 허용 목록(`op@test.dev`), Builder Day 예시 행사(가짜 데이터), 회의 1건(블록 1개), 오늘 예약된 승인 글 1건(`usedFields`에 `date`), 초안 글 1건(`issues: []`), 문체 샘플 1건을 넣는다. 실제 운영 데이터는 쓰지 않는다.
  - `SEED`(fixtures.ts) — 시드 문서 id. `loginAs(page, email)` — 로그인 화면의 「Google 계정으로 로그인」을 누르고, Auth 에뮬레이터 팝업이 load된 뒤 같은 이메일 계정을 고르거나 새로 만든다. `tabTo(page, locator)` — `Tab`만 눌러 대상에 포커스를 옮기고, 닿지 못하면 실패한다.
  - CI — `ci.yml`의 `e2e` 작업(`timeout-minutes: 20`, Java 21, `playwright install --with-deps chromium`, `pnpm test:e2e`, 실패하면 보고서 업로드). 비밀값을 쓰지 않는다.

- [ ] **Step 1: 실패하는 E2E를 쓴다.** (a) `login.spec`: 허용 목록 밖 계정은 「운영진 계정으로 로그인해 주세요」를 본다. 허용 계정은 행사 목록으로 간다. (b) `event-to-approval.spec`: 키보드만으로(`Tab`·`Enter`·`Space`) 행사의 날짜를 바꾸고 공개 확정 → 기존 승인 글이 「재확인 필요」로 바뀐 것을 캘린더에서 확인 → 글 상세에서 승인 → 게시 URL 기록 → 「게시 완료」. (c) `a11y.spec`: 로그인, 행사 목록, 행사 상세, 회의록, 캘린더, 글 상세, 설정 화면마다 `new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()`의 `violations`가 `[]`이고, `h1`이 하나이며, `main` 랜드마크가 있고, 문서에 `<meta name="robots" content="noindex, nofollow">`가 있다.
- [ ] **Step 2: `pnpm test:e2e` → 실패 확인.** 실패가 테스트 코드 문제인지 앱 문제인지 구분한다.
- [ ] **Step 3: 드러난 문제를 해당 슬라이스에서 고친다.**
- [ ] **Step 4: `pnpm test:e2e` → PASS 확인. CI에서도 통과하는지 확인한다.**
- [ ] **Step 5: 커밋** `test(e2e): 주요 흐름과 접근성 검사 추가`

---

### Task 14: 배포와 MVP 실제 실행

**Files:**
- Create: `README.md`(설치·환경 변수·배포 절차, 실제 값 없이)

1~3단계는 사용자 계정이 필요하다. 할 일을 사용자에게 알려 주고 결과를 받은 뒤 진행한다.

- [ ] **Step 1 (사용자): Firebase 프로젝트를 만든다.** Spark 플랜, Firestore(`asia-northeast3`), Authentication에서 Google 로그인 사용, 승인된 도메인에 Vercel 도메인 추가, 웹 앱 설정값과 서비스 계정 키(JSON)를 받는다.
- [ ] **Step 2 (사용자): Vercel에 `gdg-busan/newsroom`을 연결하고 환경 변수를 넣는다.** Task 1 `serverEnv`·`clientEnv`의 키 전부. `CARD_SIGNING_SECRET`은 임의 32바이트, `GITHUB_DISPATCH_TOKEN`은 이 저장소의 Actions 쓰기 권한만 가진 fine-grained token이다.
- [ ] **Step 3 (사용자): GitHub 저장소 secret에 `ANTHROPIC_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`을 넣는다.**
- [ ] **Step 4: `firebase deploy --only firestore:rules,firestore:indexes`로 규칙을 올리고 `SEED_ALLOWLIST=<운영진 이메일> pnpm tsx scripts/seed-settings.ts`로 설정을 만든다.**
- [ ] **Step 5: 배포된 앱에서 로그인하고, 허용 목록 밖 계정이 거부되는지, 응답 HTML에 `noindex`가 있고 `/robots.txt`가 전체를 막는지 확인한다.**
- [ ] **Step 6: MVP 시나리오를 실제로 돌린다.** Builder Day 행사를 만들고 공개 정보·회고·만족도 요약을 입력한다 → 문체 샘플 10~20개를 등록한다 → 후기 글 초안을 만든다 → `weekly-news`를 수동 실행해 소식 초안을 만든다 → 두 글을 검토·수정·승인한다 → 운영진이 실제 계정에 손으로 올리고(인스타 대체 텍스트 포함) 게시 URL을 기록한다. 회의록은 다음 실제 회의에서 처음 쓴다.
- [ ] **Step 7: 결과(만든 글, 검사 문제, 사용 금액)를 정리해 사용자에게 보고한다.**
- [ ] **Step 8: 커밋** `docs(readme): 설치와 배포 절차 추가`

---

### Task 15: 디자인 시스템 「교정지 + 행사 색」

실행 순서: Task 5 다음, Task 6 전에 실행한다. Task 2~4에서 만든 화면에도 적용한다.

**Files:**
- Create: `src/shared/ui/tokens.ts`, `src/shared/ui/status-tag.tsx`, `src/entities/post/ui/post-status-tag.tsx`, `src/shared/ui/event-color.ts`, `src/shared/lib/a11y/contrast.ts`, `public/fonts/PretendardVariable.woff2`, `public/fonts/LICENSE-Pretendard.txt`, `app/fonts.ts`
- Modify: `app/globals.css`(토큰, 기본 요소 스타일), `app/layout.tsx`(글꼴), `src/shared/ui/*`(shadcn 컴포넌트 재스타일), `src/entities/event/model/schema.ts`(`color`), `src/features/edit-event/ui/event-form.tsx`(행사 색 선택), `src/widgets/app-header/`, 지금까지의 화면(로그인, 행사 목록·상세, 회의록, 새 회의)
- Test: `src/shared/ui/tokens.test.ts`, `src/shared/ui/status-tag.test.tsx`, `src/shared/ui/no-generic-styles.test.ts`, `src/shared/ui/event-color.test.ts`

**Interfaces:**
- Produces:
  - `TOKENS = { paper: '#F6F4EF', sheet: '#FFFFFF', ink: '#1E1E1E', muted: '#5D5950', line: '#D8D3C8', border: '#8C877C', error: '#A4231A', focus: '#4285F4' }` — `globals.css`의 `@theme` 변수와 같은 값이다(`--color-paper` 등). shadcn 변수(`--background`, `--foreground`, `--border`, `--ring` 등)도 이 값으로 바꾼다. `@custom-variant dark`와 `.dark` 블록은 지운다.
  - `EVENT_COLORS = ['blue','green','yellow','red'] as const`, `EventColor`, `EVENT_TONES: Record<EventColor, { core: string; halftone: string; pastel: string }>` — Blue `#4285F4`/`#57CAFF`/`#C3ECF6`, Green `#34A853`/`#5CDB6D`/`#CCF6C5`, Yellow `#F9AB00`/`#FFD427`/`#FFE7A5`, Red `#EA4335`/`#FF7DAF`/`#F8D8D8`. `NEWS_COLOR: EventColor = 'green'`.
  - `STATUS_STYLE: Record<StatusTone, { fg: string; bg: string; icon: 'circle-dashed'|'triangle-alert'|'check'|'send'|'x'|'circle-alert'|'loader' }>` — draft `#4F4B44`, needsRecheck `#7A4A00`, approved `#1D6436`, posted `#174EA6`, rejected `#A4231A`, failed 글자 `#FFFFFF`·면 `#A4231A`, generating `#3F4A5A`. failed를 뺀 나머지 바탕은 `#FFFFFF`. 아이콘은 `lucide-react`의 같은 이름 컴포넌트다(설치된 버전에서 이름을 확인한다).
  - `StatusTag({ tone, label }: { tone: StatusTone; label: string })` — 아이콘(`aria-hidden`) + 글자, 1px 테두리(글자색), 모서리 4px, hover 효과 없음. `StatusTone`은 `PostStatus`와 같은 7개 문자열이고 `STATUS_STYLE`의 키다. shared는 entities를 import할 수 없으므로, `entities/post/ui/post-status-tag.tsx`의 `PostStatusTag({ status })`가 `STATUS_LABELS[status]`를 넘겨 감싼다. 이후 화면은 `PostStatusTag`를 쓴다.
  - `contrastRatio(fg: string, bg: string): number` — WCAG 2 상대 휘도 공식
  - `Event.color: EventColor`(기본값 `'blue'`)
- 글꼴: Pretendard Variable은 `next/font/local`(`weight: '45 920'`)로 `--font-sans`, Noto Serif KR은 `next/font/google`(`weight: ['700']`, 한글 subset이 없어 `preload: false`가 필요하면 설정)로 `--font-serif`, Google Sans Code는 `next/font/google`로 `--font-mono`. Pretendard 파일은 공식 저장소 릴리스(https://github.com/orioncactus/pretendard)에서 받고 OFL 라이선스 파일을 함께 커밋한다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('글자 토큰은 바탕 대비 4.5:1 이상이다', () => {
  for (const fg of [TOKENS.ink, TOKENS.muted]) {
    expect(contrastRatio(fg, TOKENS.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(fg, TOKENS.sheet)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio(TOKENS.error, TOKENS.paper)).toBeGreaterThanOrEqual(4.5);
});
test('입력 경계와 포커스는 바탕 대비 3:1 이상이다', () => {
  expect(contrastRatio(TOKENS.border, TOKENS.paper)).toBeGreaterThanOrEqual(3);
  expect(contrastRatio(TOKENS.focus, TOKENS.paper)).toBeGreaterThanOrEqual(3);
});
test('모든 상태 표시 글자는 바탕 대비 4.5:1 이상이다', () => {
  for (const s of Object.values(STATUS_STYLE)) expect(contrastRatio(s.fg, s.bg)).toBeGreaterThanOrEqual(4.5);
});
test('행사 연한 톤 위 잉크 글자는 4.5:1 이상이다', () => {
  for (const t of Object.values(EVENT_TONES)) expect(contrastRatio(TOKENS.ink, t.pastel)).toBeGreaterThanOrEqual(4.5);
});
test('상태 표시는 아이콘을 숨기고 글자로 상태를 말한다', () => {
  render(<StatusTag tone="needsRecheck" label="재확인 필요" />);
  expect(screen.getByText('재확인 필요')).toBeInTheDocument();
  expect(document.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});
```

`no-generic-styles.test.ts`는 `src/`와 `app/`의 `.ts`·`.tsx`·`.css` 파일에서 `shadow-`(단, `shadow-none` 제외), `rounded-full`, `rounded-xl`, `rounded-2xl`, `bg-gradient`, `bg-linear`, `backdrop-blur`, `dark:` 문자열이 없음을 검사한다.

- [ ] **Step 2: FAIL 확인 → 토큰·`contrastRatio`·`StatusTag`·`EVENT_TONES` 구현 → PASS 확인**
- [ ] **Step 3: `globals.css`를 바꾼다.** `body`는 `bg-paper text-ink`, 전역 `word-break: keep-all; overflow-wrap: break-word`, 표·날짜는 `font-variant-numeric: tabular-nums`. 본문 링크(`main a:not([data-plain])`)는 `text-decoration-color: var(--color-border); text-decoration-thickness: 1px; text-underline-offset: 4px`, hover에서 `var(--color-ink)` 2px. `:focus-visible`은 `outline: 2px solid var(--color-focus); outline-offset: 2px`. `::selection`은 `#FFE7A5`. `prefers-reduced-motion: reduce`에서 transition을 끈다.
- [ ] **Step 4: `src/shared/ui` 컴포넌트를 재스타일한다.** 공통: `rounded-[4px]`, 그림자·블러·확대 애니메이션 제거, transition은 `transition-colors duration-100`. Button `default`= 잉크 면 흰 글자, `outline`= 흰 면 `border` 경계, `destructive`= 흰 면 오류색 테두리·글자(채운 빨강 없음), 아이콘 없이 글자만. Input·Textarea·Select= 흰 면, `border` 1px, 높이 36px, 오류 시 오류색 2px. Checkbox= 18px, 잉크 1.5px 테두리, 체크 시 잉크 면. Tabs= 글자 탭, 활성은 700 + 잉크 2px 밑줄, 목록 아래 `line` 1px. Dialog= 흰 면, 잉크 1px 테두리, 8px 모서리, 오버레이 `ink/40`, 100ms 페이드만. Badge는 쓰지 않고 `StatusTag`로 바꾼다.
- [ ] **Step 5: 앱 헤더를 바꾼다.** 왼쪽에 명조 제호 「GDG 부산 편집실」과 고정폭 날짜줄(`2026.11.28 (토)` 형식), 오른쪽에 로고 자리와 사용자, 「로그아웃」. 아래 메뉴는 글자 링크, 활성은 700 + Blue 2px 막대(`box-shadow: inset 0 -2px 0 var(--color-focus)` 대신 `border-bottom`이나 `::after`를 쓴다. `shadow-` 금지 검사에 걸리지 않게 한다). 헤더 아래는 `line` 1px 한 줄. 로고는 GDG 키트 파일을 받기 전까지 「GDG Busan」 글자로 둔다.
- [ ] **Step 6: 행사 색을 넣는다.** `Event.color`를 스키마에 더하고(기존 문서는 `blue`로 읽는다), 행사 폼에 「행사 색」 라디오 그룹(Blue·Green·Yellow·Red, 글자 라벨과 색 견본)을 둔다. 행사 상세 제목 위에 진한 톤 4px 선, 제목 옆 행사 표지(연한 톤 면, 진한 톤 1px 테두리, 행사명)를 둔다.
- [ ] **Step 7: 지금까지의 화면에 적용한다.** 로그인, 행사 목록·상세, 회의록, 새 회의 화면에서 구획은 `section` + `h2`(Pretendard 700) + `line` 1px 위 선과 40px 간격으로 바꾸고, 화면별 임의 색·그림자·둥근 상자를 없앤다. 회의록 블록 잠금 안내와 오류 문구는 오류색과 아이콘을 함께 쓴다.
- [ ] **Step 8: `pnpm test && pnpm typecheck && pnpm lint && pnpm build` → PASS 확인. `pnpm dev`로 로그인·행사 상세·회의록 화면을 열어 견본과 비교한다.**
- [ ] **Step 9: 커밋** `feat(ui): 교정지 디자인 시스템과 행사 색 적용`

이후 Task의 화면(6, 8, 10, 11, 12, 16)은 이 토큰과 `src/shared/ui`, `StatusTag`, `EVENT_TONES`만 쓴다. Task 10의 카드 템플릿은 11.2의 인스타 카드 규칙을 따르고, `public/fonts/`에 `SourceHanSerifKR-Bold.otf`와 Google Sans Code 파일, 각 라이선스를 더한다.

---

### Task 17: Meta 자동 발행

실행 순서: Task 18 다음, Task 12 전에 실행한다. Spec 8.6, 8.6.1을 구현한다. 근거 문서: https://developers.facebook.com/docs/instagram-platform/content-publishing , https://developers.facebook.com/docs/threads/posts

**Files:**
- Create: `src/shared/lib/meta/instagram.server.ts`, `src/shared/lib/meta/threads.server.ts`, `src/shared/lib/meta/tokens.server.ts`, `src/shared/lib/meta/index.ts`, `src/features/publish-post/`(`model/publish-plan.ts`, `api/run-publish.server.ts`, `api/refresh-tokens.server.ts`), `src/features/manage-settings/ui/meta-connection-form.tsx`, `app/api/meta/connection/route.ts`, `scripts/publish-due.ts`, `scripts/refresh-meta-tokens.ts`, `.github/workflows/publish.yml`, `.github/workflows/refresh-meta-tokens.yml`
- Modify: `firestore.rules`(`system` 컬렉션은 클라이언트에서 읽기·쓰기 불가), `tests/rules/firestore.rules.test.ts`, `src/entities/post/model/schema.ts`(`publish`), `src/entities/post/model/transition.ts`(`retryPublish`, `switchToManual`), 승인 화면(Task 11, 「자동 발행」 활성화), 글 상세의 채널별 발행 상태 표시
- Test: `src/shared/lib/meta/instagram.server.test.ts`, `src/shared/lib/meta/threads.server.test.ts`, `src/features/publish-post/model/publish-plan.test.ts`, `src/features/publish-post/api/run-publish.server.test.ts`, `src/features/publish-post/api/refresh-tokens.server.test.ts`, `app/api/meta/connection/route.test.ts`

**Interfaces:**
- Consumes: `Post`, `transition`(Task 11), `cardUrl`(Task 10), `adminDb()`, `verifyOperator`(Task 2), `seoulDate`(Task 1)
- Produces:
  - `ChannelPublish = { state: 'pending'|'container'|'published'|'failed'; containerId: string|null; mediaId: string|null; permalink: string|null; error: string|null; attemptedAt: string|null; stale: boolean }`(`stale` 기본 `false`: 고치기 전 내용의 컨테이너·미디어), `Post.publish: { instagram: ChannelPublish|null; threads: ChannelPublish|null; lockedUntil: string|null; lockedBy: string|null }`(기본 모두 `null`). `lockedBy`는 잠금을 잡은 실행 id다. `channelPublishSchema`·`ChannelPublish`는 `@/shared/lib/meta`(클라이언트에서도 import 가능)에 두고 `postSchema`가 가져다 쓴다
  - 서버 전용 문서 `system/meta`: `{ instagram: { userId, username, token, expiresAt, refreshedAt, refreshFailedAt }|null, threads: { ... }|null }`. `refreshFailedAt`(ISO|null)은 마지막 갱신 실패 시각이고 경고에 쓴다. 연결할 때는 만료 시각을 알 수 없어 `expiresAt`을 연결 시각 + 60일로 두고, 첫 갱신의 `expires_in`으로 바로잡는다(설계자 판단). Graph 주소·버전·`me` 필드는 `src/shared/lib/meta/graph.server.ts`의 `GRAPH` 한 곳에 둔다(Instagram `graph.instagram.com/v27.0`, `me?fields=user_id,username`; Threads `graph.threads.com/v1.0`, `me?fields=id,username`). 토큰은 `access_token` 인자로 보낸다. `firestore.rules`는 `match /system/{doc} { allow read, write: if false; }`를 두고, 나머지 경로 규칙이 `system`을 허용하지 않게 바꾼다(Firestore 규칙은 하나라도 허용하면 통과하므로 `/{document=**}` 전체 허용을 `system` 제외로 고친다).
  - `createInstagramClient({ userId, token, fetch, sleep, log })`: `publishCarousel({ imageUrls, alts, caption, existing, onProgress }: …): Promise<ChannelPublish>` — 자식 컨테이너(`POST /{IG_ID}/media`, `image_url`, `is_carousel_item=true`, `alt_text`) → 캐러셀 컨테이너(`media_type=CAROUSEL`, `children`, `caption`) → `GET /{container}?fields=status_code`를 1분 간격 최대 5회 → `POST /{IG_ID}/media_publish`(`creation_id`) → `GET /{media_id}?fields=permalink`. `existing`에 `mediaId`가 있으면 permalink만 조회한다. `containerId`만 있으면 새로 만들지 않고 `status_code`부터 본다: `FINISHED`면 publish만, `IN_PROGRESS`면 기다렸다가 publish, `EXPIRED`·`ERROR`면 새로 만든다. `PUBLISHED`인데 `mediaId`가 없으면(게시 응답을 잃은 경우) permalink를 알 수 없으므로 다시 올리지 않고 `failed`로 「직접 올리기로 바꾸고 주소를 기록하세요」를 남긴다. `media_publish` 직전에 `content_publishing_limit`을 확인한다. 캐러셀 카드가 2~10장이 아니면 Graph를 부르지 않고 실패로 남긴다. 실패해도 던지지 않고 `failed` 상태를 돌려준다. `log`는 단계·HTTP 상태·오류 코드만 받는다. 단계마다 `ChannelPublish`를 돌려주어 호출 쪽이 저장할 수 있게 한다(`onProgress` 콜백).
  - `createThreadsClient({ userId, token, fetch, sleep, log })`: `publishText({ text, link, existing, onProgress })` — `POST /{USER_ID}/threads`(`media_type=TEXT`, `text`, `link_attachment`) → 30초 대기 → `POST /{USER_ID}/threads_publish` → permalink 조회. 같은 재시도 규칙.
  - `PUBLISH_LOCK_MS` = 30분(게시 워크플로 `timeout-minutes: 25`보다 길다). `claimable(post, now)`(트랜잭션 안에서 쓰는 잠금 조건: 대상이고 `lockedUntil`이 없거나 지남), `ownsLock(post, runId, now)`(`lockedBy === runId`, `lockedUntil > now`, 여전히 `approved`+`auto`), `finishPublish(fresh): { status?, error?, publishedUrls? }`(트랜잭션에서 다시 읽은 글의 채널 상태로만 판단한다. 채널 상태는 쓰지 않으므로 그사이 운영진이 고친 채널이 이긴다. 운영진이 승인 상태나 발행 방식을 바꿨으면 `{}`)
  - `duePosts(posts: Post[], now: Date): Post[]` — `status === 'approved'`, `publishMode === 'auto'`, `scheduledAt <= now`인 글. 두 채널이 모두 `published`인데 마무리 전에 멈춘 글도 고르고, 이 글은 Graph를 부르지 않고 마무리만 한다
  - `planChannels(post: Post): ('instagram'|'threads')[]` — `published`가 아닌 채널만
  - `runPublish(deps, now): Promise<{ published: number; failed: number }>` — `deps`는 `{ repo: PublishRepo, instagram(account, log), threads(account, log), cardUrl, appBaseUrl, clock, newRunId, log }`이다. 실행마다 `runId`를 하나 만들고, 글을 잡는 순간의 `clock()`으로 잠금을 잡는다. `PublishRepo`는 `listCandidates(): { posts, invalid }`(형식 오류 글은 건너뛰고 실패로 셈), `claim(id, runId, at)`, `assertOwned(id, runId, at)`, `saveChannel(id, runId, channel, state, at)`, `finish(id, runId)`다. `saveChannel`·`assertOwned`는 트랜잭션으로 `ownsLock`을 확인하고, 아니면 `PublishAbortError`로 그 글의 처리를 멈춘다(실패로 저장하지 않음). 클라이언트는 컨테이너 생성과 `media_publish` 직전에 `checkpoint`(= `assertOwned`)를 부른다. `finish`는 `lockedBy`가 자기 것일 때만 글 상태와 잠금 해제(`publish.lockedUntil`·`lockedBy`를 `null`)를 쓴다. Firestore 구현은 `firestorePublishRepo(db)`, 스크립트용 묶음은 `defaultPublishDeps(db, { cardUrl, appBaseUrl })`다. `APP_BASE_URL`이 `https://`가 아니면 인스타그램을 부르지 않고 실패로 남긴다. 글마다 트랜잭션으로 `publishing` 잠금(`publish.lockedUntil`, 10분)을 잡고 채널별로 게시한다. 진행 상태를 단계마다 저장한다. 두 채널이 모두 `published`면 `transition(markPosted)`로 `posted`와 `publishedUrls`를 기록한다. 하나라도 실패하면 `status: 'failed'`, `error`에 채널별 사유를 쓴다. 토큰이 없거나 만료됐으면 게시하지 않고 `failed`로 「Meta 연결이 만료됐습니다. 설정에서 다시 연결하세요.」
  - Threads 링크: 행사 글은 `info.signupUrl`, 기술 소식 글은 `sources[0]`
  - `refreshTokens(deps, now)` — 각 토큰이 발급·갱신 후 24시간이 지났으면 `GET graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token`, `GET graph.threads.com/refresh_access_token?grant_type=th_refresh_token`으로 갱신하고 새 토큰과 `expiresAt`을 저장한다. 실패해도 기존 토큰은 지우지 않고 `refreshFailedAt`을 남긴다. 저장은 저장된 토큰이 갱신 전 그대로일 때만 한다(`replaceMetaAccountIf`). 이미 만료된 토큰은 실패로 본다. `deps`는 `{ load, replace, refresh }`, 스크립트용은 `defaultRefreshDeps(db)`.
  - `POST /api/meta/connection` body `{ platform, token }` → 토큰으로 계정 id·이름을 조회해 확인한 뒤 `system/meta`에 저장하고 `{ username, expiresAt }`만 돌려준다. `GET` → `{ instagram: { username, expiresAt, refreshFailedAt }|null, threads: …|null }`(토큰은 절대 돌려주지 않는다). `DELETE` body `{ platform }` → 연결 해제.
  - 화면: `@/features/manage-settings`의 `MetaConnectionForm`, `MetaConnectionWarning`(발행 달력 위), `useMetaConnection`. `ApprovalActions`에 `autoPublishReady` prop, `@/features/review-post`의 `PublishStatus`(채널별 상태와 「다시 시도」「직접 올리기로 바꾸기」. 잠금 중이거나 `container` 채널이 있으면 버튼 대신 「게시하는 중에는 직접 올리기로 바꿀 수 없습니다」를 보인다. `META_ALREADY_PUBLISHED_MESSAGE`·`META_STALE_PUBLISHED_MESSAGE` 채널이 있으면 「다시 시도」를 숨긴다). 연결 `GET`은 `Cache-Control: no-store`. `@/shared/lib/meta`의 `canAutoPublish(status, now)`, `metaWarning(account, now)`.
  - 환경 변수 접근자(`firebaseServiceAccountJson`, `cardSigningSecret`, `appBaseUrl`, `githubDispatchToken`)는 자기 변수만 확인한다. 게시 작업은 `ANTHROPIC_API_KEY` 없이 돈다.
  - `transition` 추가 동작: `{ type: 'retryPublish' }`(`failed` → `approved`, 성공한 채널 상태는 유지), `{ type: 'switchToManual' }`(`failed`·`approved` → `approved`, `publishMode: 'manual'`). `failed`는 `publishMode === 'auto'`일 때만(생성 실패 글 제외) 허용하고 둘 다 `error`를 비운다. 내용을 바꾸는 전이(`edit`, `revise`, `undoRevision`)는 Meta에 닿지 않은 것이 확실한 채널(`pending`, 또는 `failed`이면서 `containerId`·`mediaId`가 모두 없음)만 `null`로 비우고, 그 밖의 게시되지 않은 채널은 남긴 채 `stale: true`로 표시한다. 게시된 채널은 그대로 둔다. 게시 작업은 `stale` 채널을 이렇게 다룬다: `mediaId`가 있거나 저장된 컨테이너가 `PUBLISHED`면 올리지 않고 `failed`로 `META_STALE_PUBLISHED_MESSAGE`(「예전 내용이 이미 게시됐을 수 있습니다. 계정을 확인하고 직접 올리기로 기록해 주세요」)를 남긴다(`stale` 유지). `FINISHED`·`IN_PROGRESS`·`EXPIRED`·`ERROR`면 예전 컨테이너를 버리고 지금 내용으로 새로 만든다(`stale` 해제)

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 가짜 `fetch`로 요청 순서와 인자를 검사한다.

```ts
test('캐러셀은 자식마다 대체 텍스트를 보내고 캡션은 캐러셀 컨테이너에만 넣는다', async () => {
  const fetch = fakeGraph({ statusCodes: ['IN_PROGRESS', 'FINISHED'] });
  const ig = createInstagramClient({ userId: 'ig1', token: 't', fetch, sleep: async () => {} });
  const r = await ig.publishCarousel({ imageUrls: ['https://a/1', 'https://a/2', 'https://a/3'], alts: ['일', '이', '삼'], caption: '캡션', existing: null });
  const children = fetch.calls.filter(c => c.body?.is_carousel_item === 'true');
  expect(children.map(c => c.body.alt_text)).toEqual(['일', '이', '삼']);
  expect(children.every(c => c.body.caption === undefined)).toBe(true);
  expect(fetch.calls.find(c => c.body?.media_type === 'CAROUSEL').body.caption).toBe('캡션');
  expect(r.state).toBe('published');
  expect(r.permalink).toMatch(/^https:\/\/www\.instagram\.com\//);
});
test('이미 게시된 컨테이너는 다시 만들지 않는다', async () => {
  const fetch = fakeGraph({ existingStatus: 'PUBLISHED' });
  const ig = createInstagramClient({ userId: 'ig1', token: 't', fetch, sleep: async () => {} });
  await ig.publishCarousel({ imageUrls: [], alts: [], caption: '', existing: { state: 'container', containerId: 'c9', mediaId: 'm9', permalink: null, error: null, attemptedAt: null } });
  expect(fetch.calls.some(c => c.method === 'POST')).toBe(false);
});
test('한 채널만 실패하면 성공한 채널은 다시 올리지 않는다', () => {
  const p = makePost({ status: 'failed', publishMode: 'auto', publish: { instagram: published(), threads: failedChannel() } });
  expect(planChannels(p)).toEqual(['threads']);
});
test('예약 시각 전이거나 직접 올리기인 글은 대상이 아니다', () => {
  const now = new Date('2026-12-03T03:00:00Z');
  const posts = [
    makePost({ id: 'a', status: 'approved', publishMode: 'auto', scheduledAt: '2026-12-03T03:00:00Z' }),
    makePost({ id: 'b', status: 'approved', publishMode: 'auto', scheduledAt: '2026-12-03T03:15:00Z' }),
    makePost({ id: 'c', status: 'approved', publishMode: 'manual', scheduledAt: '2026-12-03T02:00:00Z' }),
  ];
  expect(duePosts(posts, now).map(p => p.id)).toEqual(['a']);
});
test('토큰은 응답에 담기지 않는다', async () => {
  const res = await GET(authedRequest('/api/meta/connection'));
  expect(JSON.stringify(await res.json())).not.toContain('token');
});
```

rules 테스트에 「운영진도 `system/meta`를 읽고 쓸 수 없다」와 「운영진은 여전히 `events`를 읽고 쓴다」를 더한다.

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** 실제 응답 필드와 오류 코드는 구현 시점에 위 공식 문서를 읽어 맞춘다(조사에서 API를 호출하지 않았다). 일일 게시 한도(Instagram 50건/24시간, Threads 250건)는 `GET /{IG_ID}/content_publishing_limit`로 확인하고, 넘었으면 `failed`에 사유를 남긴다.
- [ ] **Step 3: 워크플로를 만든다.** `publish.yml`은 `schedule: cron '*/15 * * * *'`와 `workflow_dispatch`, `concurrency: publish`(동시에 하나만), `timeout-minutes: 25`(글 잠금 30분보다 짧게). `refresh-meta-tokens.yml`은 매주 월요일 08:00 서울(`0 23 * * 0`). secret은 `FIREBASE_SERVICE_ACCOUNT_JSON`, `APP_BASE_URL`, `CARD_SIGNING_SECRET`. 토큰은 secret이 아니라 `system/meta`에서 읽는다(갱신 결과를 저장해야 하므로). 로그에 토큰·캡션 전문을 남기지 않는다.
- [ ] **Step 4: 화면을 만든다.** 설정의 「Meta 연결」 섹션: 플랫폼별 연결 상태, 계정 이름, 만료 일시(`time`), 토큰 붙여넣기 입력(`type="password"`, `autocomplete="off"`)과 「연결」, 「연결 해제」, 만료 14일 전·갱신 실패 경고(`role="alert"`). 승인 화면의 「자동 발행」은 두 플랫폼이 모두 연결됐을 때만 활성화한다. 글 상세에는 채널별 발행 상태(대기, 게시 중, 게시 완료와 게시물 링크, 실패와 사유)와 「다시 시도」「직접 올리기로 바꾸기」를 둔다.
- [ ] **Step 5: 커밋** `feat(publish): Meta 자동 발행과 토큰 갱신 추가`

---

### Task 18: AI 수정 요청

실행 순서: Task 11 다음, Task 17 전에 실행한다. Spec 8.6.2를 구현한다.

**Files:**
- Create: `src/features/revise-post/`(`model/merge-revision.ts`, `api/revise-post.server.ts`, `api/persist-revision.server.ts`, `api/undo-revision.ts`, `api/use-revise-post.ts`, `model/prompts.ts`, `ui/revise-panel.tsx`), `src/shared/lib/prompting/`(생성과 수정이 같이 쓰는 말투·사실·형식 규칙과 `fence`), `app/api/posts/[id]/revise/route.ts`
- Modify: `src/entities/post/model/schema.ts`(`RevisionScope`, `previousContent`, `revisionLog`), `src/entities/post/model/transition.ts`(`revise`, `undoRevision`), `src/shared/lib/claude/usage.ts`·`budget.ts`(`UsageKind`에 `'revise'`, 한도 규칙은 `eventPost`와 같다), 글 상세 화면(Task 11)
- Test: `src/features/revise-post/model/merge-revision.test.ts`, `src/features/revise-post/api/revise-post.server.test.ts`, `app/api/posts/[id]/revise/route.test.ts`, `src/features/revise-post/ui/revise-panel.test.tsx`, `src/entities/post/model/transition.test.ts`

**Interfaces:**
- Consumes: `ClaudeCaller`·`defaultClaudeCaller`(Task 5), `runChecks`·프롬프트 규칙(Task 7), `loadGenerationContext`·`buildEventMaterial`(Task 8), `verifyOperator`(Task 2), `transition`·`updatePostIfUnchanged`(Task 11). `revise-post`는 `generate-post`를 import하지 않는다. 라우트(`app/`)가 문체 샘플·금지 표현·재료를 만들어 `revisePost`에 넘기고, 두 기능이 같이 쓰는 프롬프트 규칙은 `shared/lib/prompting`에 둔다.
- Produces:
  - `RevisionScope = { kind: 'all' } | { kind: 'slide'; index: number } | { kind: 'caption' } | { kind: 'threads' }`
  - `Post.previousContent: PostContent|null`, `Post.revisionLog: { at: string; by: string; scope: RevisionScope; instruction: string }[]`(최근 20건만 남긴다)
  - `mergeRevision(current: PostContent, revised: PostContent, scope: RevisionScope): PostContent` — 범위 밖의 부분은 `current` 값을 그대로 쓴다. `slide`는 그 카드의 제목·본문·대체 텍스트만 바꾼다.
  - `revisePost(caller, input: { post: Post; scope: RevisionScope; instruction: string; material; styleSamples; bannedPhrases }): Promise<{ content: PostContent; issues: string[] }>` — 한 번 부르고(`kind: 'revise'`, `effort: 'high'`), 결과를 `mergeRevision`으로 합친 뒤 `runChecks`. 문제가 남으면 그 목록을 넣어 한 번 더 고친다.
  - `POST /api/posts/[id]/revise` body `{ scope, instruction }` → `200 { post }`. 지시는 1~500자. 글이 `generating`·`posted`면 409. 재료는 처음 생성과 같은 규칙으로 만든다(행사 글은 지금 행사 문서로 `buildEventMaterial`을 다시 계산해 `checkContext`를 새로 쓰고, 기술 소식 글은 `post.checkContext`를 다시 쓴다. 없으면 `sources`만 쓴다). Claude를 부르는 동안 글의 `updatedAt`이 바뀌었으면 저장하지 않고 409「다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요」(사용량은 기록된다). 한도를 넘으면 429, Claude 거부·형식 오류는 502다. 운영진 지시는 태그로 감싸고 시스템 규칙(공개 확정 정보만, 운영 정보 금지, 메모 없는 경험담 금지, 출처 밖 사실 금지)이 지시보다 앞선다고 적는다. 300초 안에 끝나야 하므로 `export const maxDuration = 300`.
  - `transition`: `{ type: 'revise'; content; issues; previousContent; log }` → `status: 'draft'`(승인된 글도 초안으로), `{ type: 'undoRevision'; bannedPhrases? }` → `previousContent`로 되돌리고 `previousContent: null`, `checkContext`로 검사를 다시 돌린 `issues`를 쓴다. 되돌리기는 클라이언트에서 `updatePostIfUnchanged`로 저장한다(`undoRevision(post, bannedPhrases)`). `UsageKind`의 `'revise'`는 `canRun`에서 `eventPost`와 같은 한도를 쓴다.
  - `RevisePanel({ post, bannedPhrases? })` — 「수정 범위」 `select`(글 전체, 카드 1~N, 캡션, 스레드 본문), 「무엇을 바꿀까요」 `textarea`(필수, 글자 수 표시), 「수정 요청」 버튼, 진행 중 `role="status"`「고치는 중입니다」, 실패 `role="alert"`, 「되돌리기」 버튼(`previousContent`가 있을 때만), 최근 수정 요청 목록

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('카드 하나만 고치면 나머지 카드와 캡션은 그대로다', () => {
  const current = sampleContent();
  const revised = { ...sampleContent(), instagram: { caption: '바뀐 캡션', slides: current.instagram.slides.map((s, i) => ({ ...s, title: `새 제목 ${i}` })) } };
  const merged = mergeRevision(current, revised, { kind: 'slide', index: 1 });
  expect(merged.instagram.slides[0]).toEqual(current.instagram.slides[0]);
  expect(merged.instagram.slides[1].title).toBe('새 제목 1');
  expect(merged.instagram.caption).toBe(current.instagram.caption);
  expect(merged.threads).toEqual(current.threads);
});
test('승인된 글을 고치면 초안으로 돌아간다', () => {
  const p = transition(makePost({ status: 'approved' }), { type: 'revise', content: sampleContent(), issues: [], previousContent: sampleContent(), log: { at: 'x', by: 'a@gdg.dev', scope: { kind: 'caption' }, instruction: '더 짧게' } });
  expect(p.status).toBe('draft');
  expect(p.revisionLog).toHaveLength(1);
});
test('되돌리면 이전 내용으로 돌아가고 이전 내용은 비운다', () => {
  const before = sampleContent();
  const p = transition(makePost({ status: 'draft', previousContent: before }), { type: 'undoRevision' });
  expect(p.content).toEqual(before);
  expect(p.previousContent).toBeNull();
});
test('지시가 비어 있거나 500자를 넘으면 400이다', async () => {
  expect((await POST(authedRequest({ scope: { kind: 'all' }, instruction: '' }), ctx('p1'))).status).toBe(400);
  expect((await POST(authedRequest({ scope: { kind: 'all' }, instruction: 'a'.repeat(501) }), ctx('p1'))).status).toBe(400);
});
test('수정 결과도 검사를 거친다', async () => {
  const caller = fakeCaller([withWrongDate(sampleContent()), withWrongDate(sampleContent())]);
  const r = await revisePost(caller, reviseInput({ info: { date: '2026-11-21' } }));
  expect(r.issues.length).toBeGreaterThan(0);
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** 프롬프트에는 지금 글 전체, 범위, 지시, 문체 샘플, 금지 표현, 재료를 넣고 「범위 밖은 바꾸지 않는다」, 「재료에 없는 사실을 더하지 않는다」를 시스템 규칙으로 둔다. 운영진 지시가 재료 규칙(운영 정보, 미확정 값, 메모 없는 경험담)과 충돌하면 규칙이 이긴다.
- [ ] **Step 3: 글 상세 화면의 「편집」 옆에 `RevisePanel`을 붙인다.** 결과가 오면 미리보기와 편집 칸이 새 내용으로 바뀐다(문서 구독).
- [ ] **Step 4: 커밋** `feat(posts): AI 수정 요청과 되돌리기 추가`

---

### Task 22: 행사 삭제와 티켓타코 연결 화면 정리

실행 순서: MVP 이후 첫 작업(묶음 A). Spec 8.2(행사 삭제)와 8.8(연결 상태 표시)을 구현한다.

**Files:**
- Modify: `src/features/edit-event/model/delete-event.ts`(삭제. 글을 다뤄야 해서 `entities/event`가 아니라 `edit-event`에 둔다), `src/shared/ui/confirm-action.tsx`(2단계 확인 공용화), 행사 상세 위젯·화면, `src/features/link-ticketa/ui/ticketa-panel.tsx`, `src/entities/post/model/schema.ts`(`eventTitle` 보존 필드가 없으면 추가), 게시글 표시(삭제된 행사), `firestore.rules`(변경 없음: 운영진 쓰기 규칙이 삭제를 이미 허용하고 규칙 테스트만 더한다), 관련 테스트·E2E

**Interfaces:**
- `deleteEvent(eventId): Promise<'deleted' | 'locked'>` — 트랜잭션 또는 배치로: 게시 잠금이 유효한 글이 있으면 `'locked'`. 아니면 미게시 글 삭제, 게시된 글은 `eventTitle`을 남기고 그대로, 연결 회의는 `eventId: null`, 행사 문서 삭제. 이벤트에 딸린 할 일·블록 등 하위 데이터 정리 범위는 현재 저장 구조를 읽고 정해 보고서에 적는다.
- 행사 목록·달력·글 상세는 행사가 없는 글을 「삭제된 행사 · <eventTitle>」로 보이고 깨지지 않는다.
- 티켓타코 패널: 연결 전(선택 상자 + 「연결」), 연결 후(연결됨 정보 + 「연결 해제」), 해제 확인(같은 자리 2단계, Escape 취소), 해제 후 선택 상자 초기화와 상태 알림(`role="status"`).

- [ ] **Step 1: 실패하는 테스트.** 미게시 글은 지워지고 게시 글은 남는다. 잠금 글이 있으면 `'locked'`이고 아무것도 지우지 않는다. 회의 연결이 끊긴다. 해제 후 선택 상자가 비고 상태 문구가 나온다. 규칙: 운영진만 행사를 지울 수 있다.
- [ ] **Step 2: FAIL → 구현 → PASS.** 브라우저(에뮬레이터)로 행사 상세의 삭제·연결·해제를 열어 캡처하고 보고서에 남긴다.
- [ ] **Step 3: 커밋** `feat(events): 행사 삭제와 티켓타코 연결 상태 표시 정리`

---

### Task 21: Meta 연결을 서비스 내부에서 자동 처리

실행 순서: 최종 검토 수정 다음, PR 전. Spec 8.6.1의 2026-11-28 사용자 결정(운영진은 Meta 연결에 아무것도 하지 않는다)을 구현한다.

**Files:**
- Create: `scripts/connect-meta.ts`
- Modify: `src/features/manage-settings/ui/meta-connection-form.tsx`(상태만 보이는 `MetaConnectionStatus` 화면으로), `src/features/manage-settings/api/use-meta-connection.ts`(조회만), `app/api/meta/connection/route.ts`(GET만 남기고 POST·DELETE 제거), `README.md`(토큰 다시 넣는 방법), 관련 테스트(E2E 설정 화면 포함)

**Interfaces:**
- `scripts/connect-meta.ts` — 서비스 계정(`FIREBASE_SERVICE_ACCOUNT_JSON`)으로 실행. 입력은 파일 경로 인자 `--instagram-token-file`, `--instagram-account-id`, `--threads-token-file`(토큰 값을 명령줄에 쓰지 않는다). 각 토큰으로 `fetchMetaAccount`를 호출해 username이 `--expect-username`(기본 `gdg_busan`)과 다르면 저장하지 않고 종료 코드 1. 맞으면 기존 `writeMetaAccount`로 저장(Instagram `expiresAt: null`, Threads는 연결 시각+60일). 출력은 플랫폼·username·만료만. 둘 중 하나만 넣을 수도 있다.
- 설정 화면: 플랫폼마다 「`@gdg_busan` 연결됨」·「만료 없음」 또는 만료 일시·마지막 갱신(또는 실패) 시각·경고(`metaWarning`). 연결이 없으면 「아직 연결되지 않았습니다. 개발 담당에게 알려 주세요」. 입력칸·버튼 없음.
- `GET /api/meta/connection`은 그대로(운영진 확인, `no-store`). POST·DELETE와 클라이언트 훅의 쓰기 함수는 지운다.

- [ ] **Step 1: 실패하는 테스트.** 설정 화면에 토큰 입력칸·「연결」·「연결 해제」가 없다. 연결 상태와 경고가 보인다. POST·DELETE `/api/meta/connection`은 405. `connect-meta`는 username이 다르면 저장하지 않는다(가짜 fetch·가짜 db).
- [ ] **Step 2: FAIL → 구현 → PASS.**
- [ ] **Step 3: 커밋** `feat(settings): Meta 연결을 서버 내부 설정으로 바꾸고 상태만 표시`

---

### Task 20: Instagram 통합 로그인 토큰으로 게시

실행 순서: Task 13 다음, Task 14 전. Spec 8.6.1의 2026-11-28 변경(통합 로그인 토큰)을 반영한다. Task 17의 Instagram 경로만 바꾼다. Threads는 그대로다.

**확인된 사실(2026-11-28, 실제 토큰으로 호출):** 토큰은 `EAA…`로 시작하고 `graph.instagram.com`에서는 `190 Cannot parse access token`, `graph.facebook.com/v27.0/{ig-id}?fields=id,username,media_count`는 성공, `/{ig-id}/content_publishing_limit?fields=quota_usage,config`도 성공, `/me`는 `{}`. 만료 없음.

**Files:**
- Modify: `src/shared/lib/meta/graph.server.ts`(`GRAPH.instagram`), `src/shared/lib/meta/tokens.server.ts`, `src/shared/lib/meta/model.ts`, `app/api/meta/connection/route.ts`, `src/features/manage-settings/ui/meta-connection-form.tsx`, `src/features/publish-post/api/refresh-tokens.server.ts`, `src/features/publish-post/api/run-publish.server.ts`(만료 판정), 관련 테스트

**Interfaces:**
- `GRAPH.instagram.api` = `https://graph.facebook.com/v27.0`. 게시 흐름(`/{ig-id}/media`, `/media_publish`, `?fields=status_code`, `?fields=permalink`, `content_publishing_limit`)은 경로가 같다.
- Instagram 연결 입력: 토큰 + 계정 id(숫자). 서버가 `GET /{id}?fields=id,username`으로 확인하고 `{ userId, username, expiresAt: null }`을 저장한다. Threads 연결은 지금처럼 토큰만 받는다.
- `MetaAccount.expiresAt: string | null` — `null`은 만료 없음. 만료 경고·만료 판정·주간 갱신은 `null`이면 건너뛴다. 기존 문서(문자열)는 그대로 읽힌다.
- 설정 화면: Instagram 행은 「만료 없음」을 보이고, 연결 폼에 「Instagram 계정 ID」 입력(숫자, 필수, 도움말: 「Meta 앱 대시보드의 Instagram 계정 아래 숫자」)을 더한다.

**구현 메모(2026-11-28):** `GRAPH.instagram`에서 `root`·`meFields`·`refreshGrant`를 지웠다(쓰는 곳이 없다). `fetchMetaAccount`는 Instagram이면 4번째 인자 `accountId`를 `GET /{id}?fields=id,username`으로 조회하고, 라우트가 응답 `id`와 입력 id가 같은지 확인한다. 연결 라우트 본문은 Instagram `{ platform, token, accountId }`(숫자), Threads `{ platform, token }`이다. 갱신 작업은 Threads만 돌며 Instagram은 만료·갱신이 없어 건너뛴다(예전에 저장된 문자열 만료 값이 있어도 갱신하지 않고, 게시 전 판정은 그 값을 그대로 쓴다).

- [ ] **Step 1: 실패하는 테스트.** Instagram 게시가 `graph.facebook.com/v27.0`을 부른다. 연결 라우트가 id·username을 확인해 `expiresAt: null`로 저장한다(id 불일치·형식 오류는 400). `expiresAt: null` 계정은 만료 경고가 없고 주간 갱신에서 건너뛰며 게시 전 만료 판정에서 막히지 않는다. Threads 동작은 그대로다.
- [ ] **Step 2: FAIL → 구현 → PASS.**
- [ ] **Step 3: 커밋** `fix(publish): Instagram을 통합 로그인 토큰과 graph.facebook.com으로 게시`

---

### Task 19: 티켓타코 웹훅 수신

실행 순서: Task 17 다음, Task 12 전에 실행한다. Spec 8.8의 웹훅 규칙을 구현한다. 근거 문서: https://business.ticketa.co/developer/guides/webhook , https://business.ticketa.co/developer/references/webhook-events

**Files:**
- Create: `app/api/webhooks/ticketa/[secret]/route.ts`, `src/features/sync-registrations/api/handle-webhook.server.ts`
- Modify: `src/shared/config/env.server.ts`(`ticketaWebhookSecret(): string | null`), `.env.example`, `src/features/sync-registrations/api/sync-registrations.server.ts`(행사 하나만 동기화하는 함수 분리)
- Test: `src/features/sync-registrations/api/handle-webhook.server.test.ts`, `app/api/webhooks/ticketa/[secret]/route.test.ts`

**Interfaces:**
- Consumes: `createTicketaClient`·`countActiveTickets`(Task 16), `shouldDraftDeadlineReminder`·`hasReminderPost`(Task 16), `requestGeneration` 또는 GitHub dispatch(Task 8), `adminDb()`
- Produces:
  - `POST /api/webhooks/ticketa/[secret]` — `secret`을 `TICKETA_WEBHOOK_SECRET`과 `timingSafeEqual`로 비교해 다르면 404. 키나 비밀값이 설정되지 않았으면 404. 본문 크기 64KB 상한. 본문에서 행사 id만 꺼낸다(필드 이름은 웹훅 이벤트 문서에서 확인하고 한 곳에 둔다). 응답은 항상 10초 안에 2xx(처리 실패도 200으로 받고 로그에 행사 id와 오류 이름만 남긴다).
  - `syncEvent(deps, event): Promise<'synced' | 'not-linked' | 'reminder-requested'>`(처음 계획의 `syncOneEvent` 대체) — `ticketa.eventId`가 그 id인 행사를 찾아 인원을 다시 세고 `ticketa.registeredCount`·`syncedAt`만 쓴다. 기준을 넘으면 리마인드 글을 `generating`으로 표시하고 GitHub `generate.yml`을 dispatch한다(웹 라우트 안에서 Claude를 부르지 않는다).
  - 중복 처리: `webhookDeliveries/{deliveryId}` 문서를 트랜잭션으로 만들고, 이미 있으면 처리하지 않는다. 문서는 `receivedAt`만 가진다. 보안 규칙상 운영진만 읽을 수 있다.
  - `syncRegistrations`(매일 작업)는 행사 하나를 처리하는 `syncEvent(deps, event)`를 행사마다 부르도록 정리한다(동작 동일). 웹훅 처리기도 같은 `syncEvent`를 쓴다(`syncOneEvent`는 두지 않는다).
  - 재시도·시간(2026-11-28 리뷰 반영): 처리에 실패하면 `webhookDeliveries` 기록을 지우고 500을 돌려 티켓타코가 다시 보내게 한다. 성공·무시·중복·연결 안 된 행사는 200이다. 전달 id는 1~128자면 그대로 받고 문서 id와 로그에는 sha256 해시를 쓴다. 외부 호출은 응답 마감 8초 안에 끝낸다(티켓타코 호출에 `deadline`, GitHub dispatch에 `AbortSignal`, 429 `Retry-After` 대기가 마감을 넘으면 기다리지 않는다). 라우트 `maxDuration`은 15초다. `Content-Length`가 64KB를 넘으면 본문을 읽지 않고 413이다. 비밀값이 요청 로그의 경로에 남으므로 로그 열람을 제한하고, 새면 값과 티켓타코 웹훅 주소를 함께 바꾼다.
  - 구현 메모(2026-11-28): 행사 id는 `data.event_id`다(Order·Ticket·Entry 객체 모두 `event_id`를 가진다. 출처: `references/objects`). 경로는 `WEBHOOK_EVENT_ID_PATH` 한 곳에 둔다. 처리기 `handleWebhook({ deliveryId, body }, deps)`는 `test: true`·행사 id 없음·전달 id 없음은 무시하고, 연결된 행사를 찾은 뒤에만 `webhookDeliveries`를 만든다(연결되지 않은 행사는 쓰기 없음). 본문이 64KB를 넘으면 413, 깨진 JSON은 200이다. 리마인드 요청은 슬라이스 간 import를 피하려고 라우트가 `requestGeneration`을 `webhookDeps`에 넘긴다. `firestore.rules`는 `webhookDeliveries`의 클라이언트 쓰기를 막는다.

- [ ] **Step 1: 실패하는 테스트를 쓴다.** 비밀값이 틀리면 404, 맞으면 200. 연결되지 않은 행사 id는 아무것도 쓰지 않는다. 같은 delivery id를 두 번 보내면 인원 조회는 한 번만 일어난다. 본문에 인원 수가 들어 있어도 쓰지 않고 API로 센 값만 쓴다. 정원 80%를 넘으면 dispatch가 한 번 호출된다. 웹훅 본문 전체가 로그에 남지 않는다.
- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.**
- [ ] **Step 3: `TICKETA_WEBHOOK_SECRET`(32바이트 이상 임의 값)을 `.env.example`에 설명과 함께 적는다.** 실제 값은 배포 때 만들어 Vercel 환경 변수에 넣고, 티켓타코 웹훅 주소를 `https://gdg-busan-newsroom.vercel.app/api/webhooks/ticketa/<비밀값>`로 바꾼다.
- [ ] **Step 4: 커밋** `feat(ticketa): 티켓타코 웹훅 수신과 행사별 즉시 동기화 추가`

---

### Task 16: 티켓타코 연동

실행 순서: Task 9 다음, Task 10 전에 실행한다. (Task 15는 디자인 시스템이고 Task 2 다음에 실행한다.)

**Files:**
- Create: `src/shared/lib/ticketa/`(`client.server.ts`, `parse-event-page.ts`, `index.ts`), `src/entities/event/model/registration.ts`, `src/features/link-ticketa/`(`api/prefill.server.ts`, `api/use-ticketa.ts`, `ui/ticketa-panel.tsx`), `src/features/sync-registrations/api/sync-registrations.server.ts`, `app/api/ticketa/prefill/route.ts`, `app/api/ticketa/events/route.ts`, `scripts/sync-ticketa.ts`, `.github/workflows/sync-ticketa.yml`
- Modify: `src/entities/event/model/schema.ts`(`ticketa` 필드), `src/shared/config/env.server.ts`(`TICKETA_API_KEY` 선택), `.env.example`, `src/widgets/event-detail/`(패널 배치)
- Test: `src/shared/lib/ticketa/parse-event-page.test.ts`, `src/shared/lib/ticketa/client.server.test.ts`, `src/entities/event/model/registration.test.ts`, `src/features/sync-registrations/api/sync-registrations.server.test.ts`, `app/api/ticketa/prefill/route.test.ts`, `src/features/link-ticketa/ui/ticketa-panel.test.tsx`

**Interfaces:**
- Consumes: `Event`, `PublicFieldKey`(Task 2), `saveEvent`(Task 3, 위젯에서 주입), `verifyOperator`(Task 2), `requestGeneration` 또는 `runGeneration`(Task 8, 스크립트에서 주입), `Post`(Task 2)
- Produces:
  - `Event.ticketa: { eventId: string|null; registeredCount: number|null; syncedAt: string|null }`(기본값 전부 `null`)
  - `TICKETA_BASE = 'https://api.ticketa.co/v1'`
  - `createTicketaClient(deps: { apiKey: string; fetch: typeof fetch; sleep?: (ms: number) => Promise<void> }): { listEvents(): Promise<{ id: string; title: string; startAt: string }[]>; countActiveTickets(eventId: string): Promise<number> }` — `Authorization: Bearer <key>`. 목록은 `limit`·`cursor`·`has_more`·`next_cursor`로 끝까지 넘긴다. `countActiveTickets`는 `status !== 'canceled'`인 티켓 수만 세고, 응답 본문을 반환·기록하지 않는다. 429면 `Retry-After`(초)만큼 기다렸다 한 번 다시 시도한다. 그 밖의 비정상 응답은 `TicketaError(status)`. 항목 배열의 키는 문서에서 확인하지 못해 `data`로 가정했고, 응답 필드 이름은 `client.server.ts`의 `FIELDS` 한 곳에 둔다(미확인, 실제 키를 받으면 확인).
  - `parseTicketaUrl(input: string): { eventId: string; canonicalUrl: string } | null` — `https://ticketa.co/e/{id}...`와 `https://ticketa.co/event/{id}...`만 받는다. 다른 호스트는 `null`.
  - `parseEventPage(html: string, canonicalUrl: string): Partial<Record<'name'|'date'|'startTime'|'venue'|'signupUrl', string>>` — JSON-LD `Event`가 있으면 `name`, `startDate`(서울 기준 `YYYY-MM-DD`와 `HH:mm`), `location.name`을 쓴다. 없으면 `og:title`에서 접미사 ` | 티켓타코`를 뗀 값만 `name`으로 쓴다. `signupUrl`은 항상 `canonicalUrl`.
  - `POST /api/ticketa/prefill` body `{ url }` → `200 { proposals }`. `parseTicketaUrl`이 `null`이면 400. 서버가 가져오는 주소는 `canonicalUrl`뿐이다(SSRF 방지). 타임아웃 10초, 리다이렉트는 `ticketa.co` 안에서만 따른다.
  - `GET /api/ticketa/events` → `200 { events }`, `TICKETA_API_KEY`가 없으면 `200 { events: [], disabled: true }`
  - `REMINDER_THRESHOLD = 0.8`, `parseCapacity(value: string): number|null`(숫자만 뽑아 양의 정수면 반환), `shouldDraftDeadlineReminder(input: { registeredCount: number|null; capacity: number|null; hasReminderPost: boolean }): boolean`
  - `syncRegistrations(deps): Promise<{ synced: number; remindersRequested: number }>` — `ticketa.eventId`가 있고 `status !== 'done'`인 행사마다 인원을 세어 `registeredCount`·`syncedAt`만 갱신한다. `deps`는 `listEvents`·`countActiveTickets`·`savePatch(eventId, { ticketa })`·`hasReminderPost`·`requestReminder`·`now`다. 정원은 `public.capacity.confirmed`가 참일 때만 쓴다. 결과는 `{ synced, remindersRequested, failed }`이고 스크립트는 실패가 있으면 모두 처리한 뒤 종료 코드 1로 끝낸다. `hasReminderPost`는 `${eventId}__deadlineReminder` 글이 있으면(반려 포함) 참이다. 반려한 리마인드를 다시 만드는 것은 수동이다. 목록 순회는 같은 cursor 반복이나 200쪽 초과에서 `TicketaError(0)`으로 멈추고 `Retry-After` 대기는 60초가 상한이다. `shouldDraftDeadlineReminder`가 참이면 `deps.requestReminder(eventId)`를 부른다. `scripts/sync-ticketa.ts`는 `requestGeneration`에서 떼어 낸 `markGenerating`(글을 `generating`으로 표시)을 부른 뒤 `runGeneration`을 같은 작업 안에서 실행한다. 한 행사가 실패해도 나머지는 계속하고 실패 수를 로그에 남긴다.
  - `TicketaPanel({ event, onApplyProposals(proposals), onLink(ticketaEventId | null) })` — 행사 선택은 `shared/ui`의 `Select`이고 연결 해제 버튼이 있다. 제안은 저장하지 않고 `EventForm`의 `applyValues={{ seq, values }}`·`onApplied(seq)`로(부모는 채운 뒤 값을 비워 다시 마운트돼도 되풀이하지 않는다) 폼 값에 채우며 저장은 운영진이 한다. 링크 입력과 「정보 가져오기」, 제안 체크박스 목록(`fieldset`), 티켓타코 행사 선택(`select`), 신청 인원·정원·동기화 시각 표시(`time`)

- [ ] **Step 1: 실패하는 테스트를 쓴다.**

```ts
test('티켓타코 주소에서 행사 id를 뽑고 다른 호스트는 거부한다', () => {
  expect(parseTicketaUrl('https://ticketa.co/e/fb7a0c8t/l/OxQY10CO')).toEqual({ eventId: 'fb7a0c8t', canonicalUrl: 'https://ticketa.co/event/fb7a0c8t' });
  expect(parseTicketaUrl('https://ticketa.co/event/qenoc6he')).toEqual({ eventId: 'qenoc6he', canonicalUrl: 'https://ticketa.co/event/qenoc6he' });
  expect(parseTicketaUrl('https://evil.example/event/x')).toBeNull();
  expect(parseTicketaUrl('http://169.254.169.254/')).toBeNull();
});
test('JSON-LD가 있으면 일시와 장소를 서울 기준으로 채운다', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({ '@type': 'Event', name: '예시 행사', startDate: '2026-08-22T14:00:00+09:00', location: { name: '예시홀' } })}</script>`;
  expect(parseEventPage(html, 'https://ticketa.co/event/x')).toEqual({ name: '예시 행사', date: '2026-08-22', startTime: '14:00', venue: '예시홀', signupUrl: 'https://ticketa.co/event/x' });
});
test('JSON-LD가 없으면 og:title과 신청 링크만 채운다', () => {
  const html = '<meta property="og:title" content="예시 행사 | 티켓타코">';
  expect(parseEventPage(html, 'https://ticketa.co/event/x')).toEqual({ name: '예시 행사', signupUrl: 'https://ticketa.co/event/x' });
});
test('취소되지 않은 티켓만 페이지를 넘겨 가며 센다', async () => {
  const fetch = fakeFetch([
    { data: [{ status: 'paid' }, { status: 'canceled' }], has_more: true, next_cursor: 'c1' },
    { data: [{ status: 'used' }], has_more: false },
  ]);
  expect(await createTicketaClient({ apiKey: 'k', fetch }).countActiveTickets('e1')).toBe(2);
  expect(fetch.calls[1].url).toContain('cursor=c1');
  expect(fetch.calls[0].headers.Authorization).toBe('Bearer k');
});
test('정원의 80% 이상이고 리마인드 글이 없을 때만 초안을 만든다', () => {
  expect(shouldDraftDeadlineReminder({ registeredCount: 64, capacity: 80, hasReminderPost: false })).toBe(true);
  expect(shouldDraftDeadlineReminder({ registeredCount: 63, capacity: 80, hasReminderPost: false })).toBe(false);
  expect(shouldDraftDeadlineReminder({ registeredCount: 80, capacity: 80, hasReminderPost: true })).toBe(false);
  expect(shouldDraftDeadlineReminder({ registeredCount: 80, capacity: null, hasReminderPost: false })).toBe(false);
});
test('동기화는 인원과 시각만 저장한다', async () => {
  const deps = fakeSyncDeps({ events: [makeEvent({ capacity: { value: '80명', confirmed: true } }, { ticketa: { eventId: 't1', registeredCount: null, syncedAt: null } })], count: 70 });
  expect(await syncRegistrations(deps)).toEqual({ synced: 1, remindersRequested: 1 });
  expect(Object.keys(deps.saved[0].patch)).toEqual(['ticketa']);
  expect(deps.saved[0].patch.ticketa.registeredCount).toBe(70);
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS 확인.** 실제 API 응답 형태는 조사에서 호출해 보지 않았다. 필드 이름(`data`, `has_more`, `next_cursor`, `status`, `start_at`)은 https://business.ticketa.co/developer/references/api 와 `/references/objects`를 구현 시점에 읽어 맞추고, 다르면 테스트의 가짜 응답도 문서에 맞게 고친다.
- [ ] **Step 3: 라우트 테스트를 쓴다.** `prefill`은 토큰 없이 401, 티켓타코가 아닌 주소 400, 정상이면 제안을 돌려주고 서버가 요청한 주소가 `canonicalUrl`뿐이다. `events`는 키가 없으면 `disabled: true`. → 구현 → PASS
- [ ] **Step 4: `TicketaPanel` 테스트를 쓴다.** 「티켓타코 행사 링크」 입력이 `label`로 찾아지고, 제안은 체크한 것만 `onApplyProposals`로 넘어가며, 키가 없으면 연결 영역 대신 「티켓타코 API 키를 설정하면 신청 인원을 볼 수 있습니다」를 보여 준다. 신청 인원은 「신청 70명 / 정원 80명」처럼 글자로 보여 준다. → 구현 → PASS
- [ ] **Step 5: `sync-ticketa.yml`을 만든다.** `schedule: cron '0 23 * * *'`(매일 08:00 서울), `workflow_dispatch`. secret: `TICKETA_API_KEY`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `ANTHROPIC_API_KEY`. `scripts/sync-ticketa.ts`는 키가 없으면 「TICKETA_API_KEY가 없어 건너뜁니다」를 출력하고 정상 종료한다. 리마인드 요청은 `runGeneration`을 같은 작업 안에서 부르도록 주입한다. 로그에는 행사 id와 인원 수만 남긴다.
- [ ] **Step 6: 행사 상세 화면의 「공개 정보」 위에 `TicketaPanel`을 붙인다.** 제안 반영은 `saveEvent`를 쓰고 `confirmed`는 바꾸지 않는다.
- [ ] **Step 7: 커밋** `feat(ticketa): 티켓타코 정보 가져오기와 신청 인원 동기화 추가`

---

### Task 35. Firebase 예약 발행 전환

- **Files** · Firebase Functions 진입점과 배포 패키지, `firebase.json`, 발행 워크플로, 승인 안내, README, 관련 테스트.
- **Interfaces** · 예약 함수가 기존 `runPublish(deps, now)`를 호출한다. 승인·예약 일시·채널 진행 상태의 저장 형식은 유지한다.
- **Steps** · 5분 주기 함수와 장기 예약 동작을 테스트로 고정하고 실패를 확인한다. 기존 게시 로직을 연결한 뒤 함수 배포 산출물을 검증한다. Firebase 자동 실행 확인 후 GitHub의 예약 게시를 끌 수 있도록 하고 전환 순서를 문서화한다.
- **검증** · 3일·5일·15일 뒤와 지연 회차, 직접 게시 및 중복 방지, 배포 패키지 로딩, 단위 테스트·타입·린트·빌드를 확인한다.
- **커밋** · `feat(publish): Firebase 예약 함수로 자동 발행 전환`

## Spec 대응표

| Spec 항목 | Task |
| --- | --- |
| 6 사용자와 권한 | 2, 12 |
| 8.1 회의록 | 4, 6 |
| 8.2 행사 | 3 |
| 8.3 행사 게시글(대체 텍스트 포함) | 7, 8, 10 |
| 8.4 기술 소식 글 | 9 |
| 8.5 글 품질과 문체 | 7, 12 |
| 8.6 발행 캘린더와 승인 | 11 |
| 8.7 Claude 사용량 | 5, 12 |
| 8.5·8.6.2 수정·반려 기록을 다음 생성에 참고 | 미구현(기록만 남김, MVP 이후) |
| 9 제약 | Global Constraints, 14 |
| 11.1 기술 스택·문서 구조·접근성·SEO | Global Constraints, 1, 13 |
| 11.2 화면 디자인 | 15, 10 |
| 12 MVP | 14 |
| 8.8 티켓타코 연동 | 16, 19 |
| 8.6.1 Meta 연결(통합 로그인) | 17, 20 |
| 8.6 발행 방식, 8.6.1 Meta 연결 | 11, 17, 35 |
| 8.6.2 AI 수정 요청 | 18 |
