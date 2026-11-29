# 화면 개편 「차분한 작업 도구」와 기본 문체 기준 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 행사 상세·글 상세·설정을 탭·패널·저장 바 구조로 바꾸고 새 토큰을 적용하며, 기본 문체 기준을 한 파일로 모아 프롬프트와 검사가 함께 쓰게 한다.

**Architecture:** 토큰은 기존 이름(`paper`, `sheet`, `line`, `border`…)을 유지한 채 값만 바꿔 모든 화면에 한 번에 적용한다. 저장 단위는 공용 `SaveGroup`/`SaveBar`가 모으고, 각 폼은 자기 저장 버튼 대신 그룹의 구성원으로 등록한다. 문체 기준은 `src/shared/lib/prompting/voice-guide.ts`가 정본이고 프롬프트(`shared`)와 검사(`entities/post`)가 같은 패턴을 읽는다.

**Tech Stack:** Next.js App Router, React 19, Tailwind v4, Radix(`radix-ui`), react-hook-form, zod, Vitest·Testing Library, Playwright.

**Spec:** [화면 개편](../specs/2026-11-29-calm-workspace-design.md), [기본 문체 기준](../specs/2026-11-29-voice-guide-design.md). 근거 조사: [참고 조사](../research/2026-11-29-ui-redesign-research.md).

## Global Constraints

- 브랜치 `feat/calm-workspace-voice`. 커밋은 `type(scope): 한국어 요약`, 명사형 끝, AI 작성 표기 없음, 경로 지정 `git add`.
- 커밋 전 `pnpm test`, `pnpm typecheck`, `pnpm lint` 통과. 화면을 바꾼 Task는 관련 E2E를 한 파일씩 돌린다: `firebase emulators:exec --only auth,firestore --project demo-newsroom "pnpm exec tsx scripts/seed-emulator.ts && pnpm exec playwright test <파일>"`(Java 21: `JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home`).
- 색 값: 바탕 `#F7F7F8`, 패널 `#FFFFFF`, hover `#F4F4F5`, 선 `#E4E4E7`, 컨트롤 테두리 `#8A8A93`, 글자 `#18181B`, 보조 글자 `#52525B`, 포커스 `#4285F4`, 오류 `#A4231A`. 선 색(`#E4E4E7`)은 컨트롤 테두리에 쓰지 않는다.
- 글자: 화면 제목 24/32 700, 패널 제목 18/26 600, 소구역 15/24 600, 본문 15/24 400, 라벨 14/20 500, 도움말 13/20 400 보조색. 글꼴은 Pretendard 하나, 제호만 Noto Serif KR. 숫자는 `tabular-nums`.
- 모서리: 입력·버튼 6px, 패널·대화상자·팝오버 8px, 태그 4px. 그림자는 팝오버·메뉴·대화상자·아래 고정 바에만.
- 강조 버튼(`variant="default"`)은 한 영역에 하나. 빨간색(`destructive`)은 되돌릴 수 없는 삭제에만.
- 공개 정보 저장 형식 `{ value, confirmed }`, `date`=`YYYY-MM-DD`, `startTime`=`HH:mm`은 바꾸지 않는다.
- 기존 표시 문구는 이 계획이 바꾸라고 한 것만 바꾼다. 새 문구는 아래에 적힌 그대로 쓴다.
- `development.md` 「구현하며 정한 규칙」의 화면·테스트 규칙(`aria-label` 대신 `sr-only`, `select`에 `w-full min-w-0`, 빈 `role="alert"` 배치, 지연 스켈레톤 타이머, 넘치는 표 `relative`)을 지킨다.
- 공개 저장소: 테스트·예문은 가상 데이터만.

## Review Focus

1. 탭을 옮겨 다녀도 쓰던 개요 입력이 사라지지 않는다(비활성 탭 내용을 언마운트하지 않는다) — Task 4 테스트.
2. 운영 데이터의 `date`가 `2026.12.12`처럼 형식이 다르면 날짜 입력은 빈칸이 되지만 원래 글자를 보여 주고, 손대지 않고 저장해도 원래 값이 지워지지 않는다 — Task 3 테스트.
3. 저장 바의 「저장」이 구성원 하나의 검사 실패로 멈추면 다른 구성원의 변경도 저장하지 않고 오류 필드로 포커스한다(모든 구성원을 먼저 검사한다. 숨은 탭이면 그 탭으로 옮긴다) — Task 2·4 테스트.
4. 「」·따옴표 안의 행사 제목(예: 「AI에 있어서의 윤리」)은 번역투 검사에 걸리지 않는다 — Task 8 테스트.
5. 예전 글(`checkContext`에 `maxEmoji` 없음)을 수정·되돌리기해도 검사가 기본값 3으로 돈다 — Task 8 테스트.

---

### Task 1: 토큰과 공용 UI 모양

**Files:**
- Modify: `app/globals.css`, `src/shared/ui/tokens.ts`, `src/shared/ui/tokens.test.ts`, `app/fonts.ts`
- Modify: `src/shared/ui/{button,input,textarea,select,label,tag,status-tag,tabs,dialog,checkbox}.tsx`
- Modify: `src/widgets/app-header/ui/app-header.tsx`, `app/(operator)/layout.tsx`(바탕·폭)
- Create: `src/shared/ui/panel.tsx`, `src/shared/ui/panel.test.tsx`

**Interfaces:**
- Produces: `Panel({ title, titleId?, description?, actions?, children, className? })` — `<section aria-labelledby>` 흰 바탕 `border-line rounded-lg p-6 max-sm:p-4`, 제목 `h2` 18/26 600, 설명 13 보조색, `actions`는 제목 줄 오른쪽. 새 토큰 `--color-hover: #f4f4f5`(`TOKENS.hover`).

- [ ] **Step 1:** `tokens.test.ts`에 새 값 기대를 쓴다: `TOKENS.paper === '#F7F7F8'`, `sheet '#FFFFFF'`, `ink '#18181B'`, `muted '#52525B'`, `line '#E4E4E7'`, `border '#8A8A93'`, `hover '#F4F4F5'`, 그리고 기존처럼 `globals.css`의 `@theme` 값과 같음. `panel.test.tsx`: `Panel`이 `region`(이름=제목)으로 잡히고 `actions`가 렌더된다.
- [ ] **Step 2:** `pnpm vitest run src/shared/ui/tokens.test.ts src/shared/ui/panel.test.tsx` → FAIL.
- [ ] **Step 3:** 값을 바꾼다. 명세의 토큰 이름(`canvas`, `surface`, `control`)은 기존 이름(`paper`, `sheet`, `border`)에 대응시켜 이름을 유지한다(설계자 판단: 전 화면 클래스 변경을 피한다). shadcn `:root` 변수도 같은 값. `--radius-sm/md` 6px, `--radius-lg` 8px. `h1` 24/32 700, `h2` 18/26 600, `h3` 15/24 600. `--font-mono`를 `var(--font-sans)`로 바꾸고 `body`에 `font-variant-numeric: tabular-nums`; 카드 이미지가 Google Sans Code를 쓰는지 확인해 웹 글꼴 로드만 뺀다. 버튼·입력·select·textarea `rounded-[4px]` → `rounded-md`, 라벨 14/500. 버튼 `outline`·`secondary`·`ghost` hover는 `bg-hover`. 헤더는 흰 바탕+아래 `line`, 본문 영역은 `bg-paper`. `Panel` 구현.
- [ ] **Step 4:** `pnpm test && pnpm typecheck && pnpm lint` PASS. `no-generic-styles.test.ts`가 막으면 규칙대로 이름 있는 컴포넌트로 푼다.
- [ ] **Step 5:** `tests/e2e/screens.spec.ts`를 돌리고 `test-results/screens/*-1280.png`, `*-390.png`를 열어 깨진 화면이 없는지 본다.
- [ ] **Step 6:** `git commit -m "feat(ui): 차분한 작업 도구 토큰과 공용 패널 적용"`

### Task 2: 저장 바와 저장 그룹

**Files:**
- Create: `src/shared/ui/save-bar.tsx`, `src/shared/ui/save-bar.test.tsx`

**Interfaces:**
- Produces:
  - `SaveGroup({ children })` — 구성원과 결과 상태를 갖는 컨텍스트.
  - `useSaveMember(member: { id: string; isDirty: boolean; submit: () => Promise<boolean>; reset: () => void }): void` — 렌더마다 최신 값을 등록, 언마운트 때 해제. `submit`은 검사 실패 시 `false`.
  - `SaveBar()` — 구성원 중 하나라도 `isDirty`면 화면 아래 `sticky bottom-0` 흰 바(위 `line`, 그림자)를 그린다. 문구 「저장하지 않은 변경이 있습니다」, 버튼 「되돌리기」(outline)·「저장」(default). 결과는 `role="status"`로 「저장했습니다」, 실패는 `role="alert"`로 「저장하지 못했습니다. 다시 시도해 주세요.」, 검사 실패는 「입력한 값을 확인해 주세요.」(최종 검토에서 추가). `role="status"` 요소는 바가 보이는 동안 늘 둔다.
  - `useSaveStatus(): { setNotice(text: string): void }` — 구성원이 저장 결과 안내(예: 재확인 건수)를 바 상태 문구로 넘길 때 쓴다.

- [ ] **Step 1: 실패 테스트** (`save-bar.test.tsx`)
  - `hides bar when no member is dirty` — 바·버튼 없음.
  - `shows bar and saves only dirty members in order` — 구성원 A(dirty), B(clean), C(dirty) → 「저장」 클릭 시 A·C의 `submit`만 순서대로 호출, 끝나면 「저장했습니다」.
  - `stops at first failed submit` — A `submit`이 `false` → C 호출 안 함, 성공 문구 없음.
  - `revert calls reset on dirty members`.
  - `asks before leaving when dirty` — `beforeunload` 이벤트의 `defaultPrevented`가 `true`; 같은 출처 다른 경로 `<a>` 클릭에서 `window.confirm`(스텁 `false`)이면 이동 막힘(`defaultPrevented`).
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 떠나기 확인은 dirty일 때만 `beforeunload`와 문서 `click` 캡처(같은 출처·다른 `pathname`의 `a[href]`, 수정키·`target=_blank` 제외)로 `window.confirm('저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?')`. `scroll-padding-bottom`을 바 높이(64px)만큼 `html`에 준다(바가 있을 때만). 바 높이 64px, 390px에서 버튼 높이 44px.
- [ ] **Step 4:** 테스트·typecheck·lint PASS.
- [ ] **Step 5:** `git commit -m "feat(ui): 저장 그룹과 저장 바 추가"`

### Task 3: 행사 폼 공개 정보 개편

**Files:**
- Modify: `src/features/edit-event/ui/event-form.tsx`, `src/features/edit-event/ui/event-form.test.tsx`, `src/features/edit-event/index.ts`
- Modify: 「개요 저장」·「공개 확정」을 누르는 E2E(`tests/e2e/event-*.spec.ts` 등, `grep -l "개요 저장\|공개 확정" tests/e2e`)

**Interfaces:**
- Consumes: Task 1 `Panel`, Task 2 `useSaveMember`, `useSaveStatus`.
- Produces: `EventForm` props에서 `status` 제거, 저장 버튼 제거. 대신 `useSaveMember({ id: section, … })`로 등록한다. `onSave`는 그대로 `(patch) => Promise<string | void>`로 바꿔, 돌려준 문자열을 `setNotice`로 넘긴다. 내보내기 추가: `countConfirmed(publicInfo: Event['public']): { confirmed: number; total: number }`(entities가 아니라 이 슬라이스 `model/`에 두고 Task 4가 import).

- [ ] **Step 1: 실패 테스트** (`event-form.test.tsx`, `SaveGroup`+`SaveBar`로 감싸 렌더)
  - 공개 정보에 체크박스가 없다(`queryAllByRole('checkbox')` 0개).
  - 미확정 필드 라벨 옆에 「미확정」 글자가 있고 입력의 `aria-describedby`가 그것을 가리킨다; 「확정」 버튼(접근 이름 「신청 시작일 확정」, `sr-only` 앞말) 클릭 → 저장 바 「저장」 → `onSave`의 `public.signupOpens.confirmed === true`.
  - 확정 필드에는 「확정 취소」 버튼(보조색 ghost, 이름 「행사명 확정 취소」)이 있고 누르면 `confirmed: false`(설계자 판단: 체크박스 대신 해제 수단).
  - 머리에 「확정 7 / 13」(가상 데이터 기준 값), 「채운 항목 모두 확정」은 값이 있는 미확정 필드만 확정한다(빈 필드는 미확정 유지).
  - `date`·`signupOpens`·`signupCloses` 입력은 `type="date"`, `startTime`은 `type="time"`·`step="300"`.
  - Review Focus 2: `date.value='2026.12.12'`면 도움말 「저장된 값 「2026.12.12」은 형식이 달라 비어 보입니다. 다시 입력해 주세요」가 보이고, 그 필드를 건드리지 않고 다른 필드만 바꿔 저장하면 `date.value`는 `'2026.12.12'`로 남는다. `startTime`도 같은 규칙(`HH:mm` 아님).
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 형식이 다른 저장값은 날짜·시각 입력을 비제어 기본값 `''`로 두되, 사용자가 그 입력을 바꾸지 않았으면(react-hook-form `dirtyFields`) 제출 때 원래 값을 그대로 넘긴다. 구역 묶음은 `Panel`로: 개요는 「기본 정보」(제목·행사 색)·「공개 정보」·「행사 목적」(설명 「운영진만 봅니다. SNS 글에는 쓰지 않습니다.」) 세 패널, 운영은 「운영 정보」, 후기는 기존 제목 유지. 공개 정보 설명 「확정한 항목만 SNS 글에 씁니다.」. 2열은 `md:grid-cols-2`, 필드 사이 16, 라벨–입력 8.
- [ ] **Step 4:** 단위 테스트, 고친 E2E 파일 PASS.
- [ ] **Step 5:** `git commit -m "feat(events): 공개 정보 확정 표시와 날짜·시각 입력 개편"`

### Task 4: 행사 상세 탭

**Files:**
- Modify: `src/widgets/event-detail/ui/event-detail.tsx`
- Create: `src/widgets/event-detail/ui/event-detail.test.tsx`(없으면), `src/widgets/event-detail/model/next-post.ts`, `next-post.test.ts`
- Modify: 행사 상세 섹션 앵커(`#sec-…`)·「후기 재료」 제목에 기대는 E2E

**Interfaces:**
- Consumes: Task 3 `countConfirmed`, `EventForm`(저장 버튼 없음), Task 2 `SaveGroup`/`SaveBar`, `computeSchedule`(`@/entities/event`).
- Produces: `nextPost(rows: ScheduleRow[], today: string): ScheduleRow | null` — `enabled`이고 `state`가 `planned`·`due`·`needsConfirm`이며 `dueDate >= today`인 줄 중 가장 이른 것.

- [ ] **Step 1: 실패 테스트**
  - `next-post.test.ts`: 지난 줄·꺼진 줄·`exists` 제외, 예정일 가장 이른 줄 선택, 없으면 `null`.
  - `event-detail.test.tsx`: 탭 5개 「개요」「일정·글」「회의」「운영」「후기」(`role="tab"`), 기본 선택 「개요」; `?tab=ops`로 열면 「운영」 선택; 탭 클릭 시 `router.replace('?tab=posts', { scroll: false })`.
  - Review Focus 1: 개요의 행사명을 바꾸고 「운영」 탭 → 「개요」 탭으로 돌아오면 바꾼 값이 남아 있고 저장 바가 보인다.
  - 머리: 날짜·시각(`2026.12.12 (토) 14:00`), 장소, 「다음 게시 카운트다운 D-7 · 12.05」, 미확정이 있으면 「공개 정보 미확정 n」 태그.
  - 「행사 삭제」는 「운영」 탭 맨 아래 「위험 구역」 패널에 있다.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. `Tabs`의 `TabsContent`는 `forceMount`+`data-[state=inactive]:hidden`. 탭 값 `overview|posts|meetings|ops|review`, 「일정·글」·「회의」 탭 글자 뒤에 개수(글 줄 수, 회의 수)를 보조색으로. 「후기」 탭은 후기 재료 패널과 「만족도」 패널(`surveyDashboard`). `SectionIndex`는 이 화면에서 뺀다(다른 사용처가 없으면 컴포넌트도 지운다). 페이지 전체를 `SaveGroup`으로 감싸고 `SaveBar`를 끝에 둔다. 「다음 게시」에 필요한 자동 일정 설정은 `ScheduleTable`이 읽는 방식 그대로 읽는다.
- [ ] **Step 4:** 단위 테스트 PASS, `event-schedule.spec.ts`·`event-delete.spec.ts`·`event-review.spec.ts`·`event-to-approval.spec.ts`·`screens.spec.ts` PASS, 캡처 확인(1280·390, 빈 데이터 포함).
- [ ] **Step 5:** `git commit -m "feat(events): 행사 상세를 탭과 저장 바로 개편"`

### Task 5: 글 상세 배치

**Files:**
- Modify: `src/views/post-detail/ui/post-detail-page.tsx`, `src/widgets/post-preview/ui/post-preview.tsx`, `src/widgets/post-preview/index.ts`
- Modify: `src/features/review-post/ui/{post-editor,approval-actions}.tsx`(+테스트), `src/features/revise-post/ui/revise-panel.tsx`(+테스트)
- Modify: 글 상세 E2E(`event-to-approval.spec.ts`, `posts-new.spec.ts`, `review-photos.spec.ts`)

**Interfaces:**
- Produces:
  - `CardPreview({ post, index, cardUrl, onCopy }: { post: Post; index: number; cardUrl: string; onCopy: (text: string, what: string) => void })` — 한 장의 이미지(또는 「게시 후 사진을 지웠습니다」)와 「이미지 받기」.
  - `PostEditor`에 `renderSlidePreview?: (index: number) => ReactNode` — 있으면 카드마다 왼쪽(216px)에 그리고 편집 칸을 오른쪽에 둔다(`sm` 미만은 위아래). 카드 패널 제목 「카드」 + 「n장」.
  - `RevisePanel`에 `onRegenerate?: () => void`, `regenerateState?: 'idle' | 'pending' | 'success' | { error: string }` — 버튼 「처음부터 다시 만들기」(outline)와 기존 상태 문구를 이 패널로 옮긴다.
  - `ApprovalActions`에서 `onRegenerate` 제거. 「반려」는 `variant="outline"`. `actionsClassName?: string` — 승인·반려 버튼 줄에 붙는 클래스.

- [ ] **Step 1: 실패 테스트**
  - `post-editor.test.tsx`: `renderSlidePreview`를 주면 카드마다 그 내용이 해당 카드 편집 칸과 같은 묶음(`group`, 이름 「카드 1」)에 있다.
  - `approval-actions.test.tsx`: 「반려」 버튼이 `data-variant="outline"`; 「다시 만들기」 없음.
  - `revise-panel.test.tsx`: 「처음부터 다시 만들기」 클릭 → `onRegenerate` 호출; `regenerateState='pending'`이면 「다시 만들고 있습니다」.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 페이지 배치. `lg` 이상: 왼쪽 열 `Panel` 순서 「카드」(미리보기+편집) → 「본문」(캡션·스레드·「수정 저장」) → 「AI로 다시 쓰기」; 오른쪽 열(`lg:sticky lg:top-4`, 폭 320~360) 「승인」(검사 결과, 예약 일시, 발행 방식, 승인·반려) → 「운영진 메모 (선택)」 → 「게시 기록」/「자동 발행」 → 「출처」. 복사 안내 `role="status"`는 페이지에 하나. `lg` 미만: 제목 아래 탭 「미리보기」「편집」「승인」(기본 「편집」, `forceMount`); 「미리보기」는 기존 카드 목록·캡션 복사, 「편집」은 카드·본문·AI 패널, 「승인」은 오른쪽 열 전체. 승인·반려 버튼 줄은 `actionsClassName="max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 …"`로 화면 아래 고정(흰 바, 그림자, 버튼 높이 44, 아래 안전 여백). 「수정 저장」은 고정 바에 넣지 않는다(설계자 판단: 두 기능 슬라이스의 버튼을 한 줄로 묶지 않는다. 명세 §3-4의 고정 바는 반려·승인). `html`에 `max-lg:scroll-pb-[88px]`.
- [ ] **Step 4:** 단위·E2E PASS, `screens.spec.ts` 캡처의 `post-detail-1280/390` 확인.
- [ ] **Step 5:** 명세 §3-4에 고정 바 결정을 「설계자 판단」으로 적는다. `git commit -m "feat(posts): 글 상세를 카드별 편집과 고정 승인 패널로 개편"`

### Task 6: 설정 하위 화면

**Files:**
- Modify: `src/views/settings/ui/settings-page.tsx`(+테스트), `app/(operator)/settings/page.tsx`(검색 매개변수 전달이 필요하면)
- Modify: `src/features/manage-settings/ui/{list-form,cap-form,auto-schedule-form,limits-form}.tsx`(+테스트)
- Modify: `tests/e2e/settings-limits.spec.ts`, 설정 저장을 누르는 다른 E2E

**Interfaces:**
- Consumes: Task 1 `Panel`, Task 2 `SaveGroup`·`SaveBar`·`useSaveMember`.
- Produces: 설정 하위 화면 값 `SettingsSection = 'team' | 'quality' | 'automation' | 'connections'`, 주소 `/settings?section=quality`(기본 `team`). 각 폼은 저장 버튼을 빼고 `useSaveMember({ id, isDirty, submit, reset })`로 등록한다. `submit`은 검사 실패면 `false`, 저장 실패면 throw(바가 실패 문구를 띄운다).

- [ ] **Step 1: 실패 테스트**
  - `settings-page.test.tsx`: 왼쪽 `nav`(이름 「설정 메뉴」)에 링크 「운영진」「글 품질」「자동화」「연결」, 현재 항목 `aria-current="page"`. `section=quality`면 「문체 샘플」「금지 표현」「소식 출처」「입력 제한」만, `automation`이면 「Claude 사용량」「자동 일정」, `connections`면 「Meta 연결」「Google 연결」.
  - 금지 표현과 입력 제한을 함께 바꾸고 바의 「저장」 한 번 → 두 저장 함수가 모두 불린다.
  - 「샘플 추가」·운영진 「추가」·「삭제」는 바와 상관없이 바로 반영(기존 테스트 유지).
  - 각 폼 테스트에서 「저장」 버튼 기대를 저장 바 기대로 바꾼다.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 왼쪽 메뉴 폭 200~220, 현재 항목은 흰 바탕+`line` 테두리+600. 하위 화면 제목은 `h2`, 각 섹션은 `Panel`(섹션 제목 `h3`로 내려 단계를 지킨다). 목차 「Google Calendar 연결」과 제목 「Google 연결」 차이는 제목 「Google 연결」로 통일. 하위 화면을 옮길 때 dirty면 Task 2 확인이 뜬다.
- [ ] **Step 4:** 단위·`settings-limits.spec.ts`·`screens.spec.ts` PASS, `settings-1280/390` 캡처 확인.
- [ ] **Step 5:** `git commit -m "feat(settings): 설정을 하위 화면 4개와 저장 바로 개편"`

### Task 7: 기본 문체 기준과 프롬프트

**Files:**
- Create: `src/shared/lib/prompting/voice-guide.ts`, `src/shared/lib/prompting/voice-guide.test.ts`
- Modify: `src/shared/lib/prompting/index.ts`, `src/shared/lib/prompting/index.test.ts`, `src/entities/post/model/checks.ts`(`DEFAULT_BANNED_PHRASES`)

**Interfaces:**
- Produces:
  - `VOICE_GUIDE: string` — Markdown, 2,000자 이하. 절: 「원칙」「말투」「피할 표현」「표기」「채널 형식」「참고 출처」. 출처는 공개 자료만(카카오엔터프라이즈 「개발자를 위한 테크니컬 라이팅 10계명」, 국립국어원 한국어 어문 규범·외래어 표기법, `epoko77-ai/im-not-ai`). im-not-ai 항목은 원문을 확인한 것만 넣는다.
  - `type VoiceCategory = 'translationese' | 'cliche'`; `VOICE_PATTERNS: readonly { id: string; label: string; re: RegExp; category: VoiceCategory }[]` — 최소 항목: 번역투 「~에 있어서」「~를 가지고 있다」「~되어진다」「~에 의해」「~에서의」「~으로의」, 상투구 「결론적으로」「이를 통해」「정리하자면」「중요한 것은」「핵심은」. `label`은 검사 문구에 그대로 들어간다(예: `~에 있어서`).
  - `styleSection(samples)` — 샘플 유무와 관계없이 `VOICE_GUIDE`의 말투를 넣고, 샘플이 있으면 그 아래 `<style_samples>`를 붙인다. `writingRules(bannedPhrases)` — `VOICE_GUIDE`의 피할 표현을 쓰고 설정 금지 표현을 `<banned_phrases>`로 붙인다.
  - `DEFAULT_BANNED_PHRASES` = `['시사하는 바가 크다', '할 때입니다', '게임 체인저', '혁신적인', '놀라운']`.

- [ ] **Step 1: 실패 테스트**
  - `voice-guide.test.ts`: `VOICE_GUIDE.length <= 2000`; 여섯 절 제목 포함; 개인 지침 경로(`agent-guidelines`, `~/`)를 포함하지 않음; 각 패턴에 걸려야 하는 예문과 걸리면 안 되는 예문(예: 「있어서 좋았어요」는 `~에 있어서`에 안 걸림, 「의해」 단독 명사 문맥 등)을 표로 검사.
  - `index.test.ts`: 샘플이 있을 때도 `styleSection` 결과에 기본 말투 문장이 있다; `writingRules([])`에 「피할 표현」이 있다.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 생성(`generate-post`)·AI 수정(`revise-post`)·자체 검토 프롬프트가 `styleSection`·`writingRules`를 이미 쓰는지 확인하고, 안 쓰는 곳이 있으면 같은 함수로 바꾼다. `reviewPrompt` 1·2번 항목을 「기본 문체 기준과 문체 샘플」로 바꾼다.
- [ ] **Step 4:** `pnpm test` PASS(프롬프트 스냅숏이 있으면 내용 확인 후 갱신).
- [ ] **Step 5:** `git commit -m "feat(prompting): 기본 문체 기준을 한 파일로 모아 항상 적용"`

### Task 8: 문체 검사

**Files:**
- Create: `src/entities/post/model/voice-checks.ts`, `voice-checks.test.ts`
- Modify: `src/entities/post/model/checks.ts`(+테스트), `checkContext`를 만들고 읽는 곳(`grep -rn checkContext src`): 생성 파이프라인, AI 수정, 되돌리기, 직접 수정 저장(`savePostEdit`)

**Interfaces:**
- Consumes: Task 7 `VOICE_PATTERNS`.
- Produces:
  - `countEmoji(text: string): number`, `maxEmojiFromSamples(samples: { text: string }[]): number` — 샘플 중 최대 이모지 수, 샘플이 없으면 `3`.
  - `findVoiceIssues(c: PostContent, opts: { maxEmoji: number }): { issues: string[]; matched: string[] }` — `matched`는 걸린 원문 조각(금지 표현 중복 제거용).
  - `runChecks` ctx에 `maxEmoji?: number`(없으면 `3`). 저장된 `checkContext`에 `maxEmoji`를 더한다(스키마 기본값 3).

- [ ] **Step 1: 실패 테스트** (`voice-checks.test.ts`)
  - 번역투: 캡션 「행사 준비에 있어서 중요한 점」 → `번역투 「~에 있어서」를 썼습니다`.
  - Review Focus 4: 「AI에 있어서의 윤리」를 「」 안에 쓰면 이슈 없음; 따옴표("…")도 같음.
  - 종결어미: 캡션에 합니다체 2문장+해요체 2문장 → `캡션에 합니다체와 해요체가 섞였습니다`; 각 1문장이면 이슈 없음. 스레드 본문은 `스레드 본문에 …`로 따로 판정.
  - 해시태그: 캡션 `#a #b #c` → 없음, `#a #b #c #d #e` → `해시태그가 5개입니다(3개까지)`.
  - 이모지: `maxEmoji=2`, 이모지 6개 → `이모지가 6개입니다(문체 샘플 최대 2개)`; 샘플이 없어 기본값 3이면 `이모지가 6개입니다(3개까지)`.
  - `checks.test.ts`: 설정 금지 표현에 「결론적으로」가 있고 본문에 「결론적으로」가 있으면 결과에 한 번만 보인다(상투구 문구로).
  - Review Focus 5: `checkContext`에 `maxEmoji`가 없는 저장 글을 되돌리기·수정 검사하면 기본값 3으로 판정한다(해당 경로 테스트에 추가).
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현. 검사 전 「…」·『…』·"…"·'…'·“…” 안을 지운다. 종결어미는 문장 끝(`[.!?…]` 또는 줄 끝) 형태만 센다: 합니다체 `(니다|니까|십시오)$`, 해요체 `요$`. 생성 때 `maxEmoji`는 그 채널 샘플로 계산해 `checkContext`에 저장한다. `runChecks`에서 금지 표현 결과 중 `matched`에 포함된 것은 뺀다.
- [ ] **Step 4:** `pnpm test`·typecheck·lint PASS.
- [ ] **Step 5:** `git commit -m "feat(posts): 번역투·종결어미·이모지·해시태그 문체 검사 추가"`

### Task 9: 설정에 기본 문체 기준 보이기와 문서 정리

**Files:**
- Modify: `src/views/settings/ui/settings-page.tsx`(+테스트) — 「글 품질」 맨 위 `Panel` 「기본 문체 기준」, 설명 「AI가 글을 쓰고 검사할 때 따르는 기준입니다. 바꾸려면 개발 담당에게 알려 주세요.」, 본문은 `VOICE_GUIDE`를 줄 단위로 그린다(`##` 줄은 `h4`, `- ` 줄은 목록, 나머지 문단; 새 Markdown 의존성 없음).
- Modify: `docs/superpowers/specs/2026-11-28-newsroom-design.md` §11.2(새 명세로 대체됐다고 적고 링크), `docs/agents/development.md`(「구현 기준 · 화면」의 §11.2 언급을 새 명세 §5로, 이번 작업의 교훈), `README.md`에 화면 설명이 있으면 맞춘다.

- [ ] **Step 1:** 테스트: `section=quality`에서 「기본 문체 기준」 패널과 「피할 표현」 제목이 보이고, 편집 가능한 입력이 없다.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS.
- [ ] **Step 3:** `pnpm test:e2e` 전체(흐름·a11y·screens) PASS, `pnpm build`(Firebase 환경 변수 비움) 경고 없음, 캡처 전체 확인(로딩·빈·오류 상태 포함).
- [ ] **Step 4:** `git commit -m "feat(settings): 기본 문체 기준 표시"`, 문서만 바뀐 부분은 `git commit -m "docs(agents): 화면 개편과 문체 기준 반영"`

## Spec 대응표

| 명세 | Task |
| --- | --- |
| 화면 §3-1 행사 상세 탭·머리·`?tab=` | 4 |
| 화면 §3-2 미확정 태그·확정 n/13·모두 확정 | 3 |
| 화면 §3-3 날짜·시각 입력 | 3 |
| 화면 §3-4 글 상세 1280·390 | 5 |
| 화면 §3-5 강조 버튼·반려·다시 만들기 이동 | 1, 5 |
| 화면 §3-6 설정 하위 화면·저장 바 | 2, 6 |
| 화면 §3-7 떠나기 확인 | 2 |
| 화면 §3-8·§5 토큰 | 1 |
| 화면 §7-1 형식 다른 저장값 | 3 |
| 문체 §3-1·§3-2·§5.1~5.3 기준·프롬프트·금지 표현 | 7 |
| 문체 §3-3·§3-4·§5.4·§6 검사 | 8 |
| 문체 §3-5 설정에 읽기 전용 표시 | 9 |
