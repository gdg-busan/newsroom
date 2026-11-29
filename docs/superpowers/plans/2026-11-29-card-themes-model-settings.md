# 카드 테마·카드 틀과 Claude 모델 설정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 인스타 카드를 테마 3종 × 카드 틀 8종으로 그리고, 설정에서 작업별 Claude 모델을 고르게 한다.

**Architecture:** 카드 쪽은 저장 데이터에 `layout`(카드)과 `cardTheme`(행사)을 더하고, 렌더러가 테마 프레임 + 틀 컴포넌트로 그린다. 사실(날짜·장소·숫자)은 렌더 시점에 행사·설문 문서에서 읽는다. 모델 쪽은 호출기가 작업 종류로 모델을 고르고, 가격표·기능 판정·목록 캐시를 `src/shared/lib/claude`에 둔다.

**Tech Stack:** Next.js App Router, `next/og`(Satori) + sharp, zod, `@anthropic-ai/sdk` 1.x(`client.models.list()`), Firebase Admin, Vitest, Playwright.

**Spec:** [카드 테마와 카드 틀](../specs/2026-11-29-card-themes-design.md), [Claude 모델 설정](../specs/2026-11-29-claude-model-settings-design.md). 견본: https://claude.ai/artifact/MA2LFtC6nNvujAF4bXCNVH

## Global Constraints

- 브랜치 `feat/card-themes-model-settings`(worktree `../gdg-busan-next`). 커밋은 `type(scope): 한국어 요약`, 명사형 끝, AI 작성 표기 없음, 경로 지정 `git add`.
- 커밋 전 `pnpm test`, `pnpm typecheck`, `pnpm lint`. E2E는 `JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home firebase emulators:exec --only auth,firestore --project demo-newsroom "pnpm exec tsx scripts/seed-emulator.ts && pnpm exec playwright test tests/e2e/<file>"`. 다른 세션의 :8000 서버를 끄거나 `.next`를 지우지 않는다.
- 카드 색은 `src/entities/post/model/card-tokens.ts` 한 파일에만 둔다: blue `#4285F4`, red `#EA4335`, yellow `#FBBC05`, green `#34A853`, ink `#202124`, paper `#F8F9FA`, white `#FFFFFF`. 보조 글자는 ink + opacity 0.6. 흰 바탕 작은 글자에 노랑을 쓰지 않는다.
- 4색 순서는 카드 인덱스 기준 blue → red → yellow → green.
- Satori 제약: 자식이 둘 이상인 `div`는 `display: flex`, grid 없음, 겹침은 absolute. 글꼴은 OTF/TTF만.
- 카드의 사실 칸은 공개 확정 정보·설문·티켓타코 값에서만 읽는다. 값이 없으면 그 줄을 그리지 않는다.
- 저장 스키마는 느슨하게, 새 필드는 기본값을 둔다(「구현하며 정한 규칙」).
- Claude 호출은 `@/shared/lib/claude` 호출기로만. Models API도 서버에서만. 테스트에서 실제 API를 부르지 않는다.
- 공개 저장소: 테스트·자료에 가상 데이터만.

## Review Focus

1. 예전 글(카드에 `layout` 없음)과 예전 행사(`cardTheme` 없음)가 그대로 읽히고 그려진다 — Task 1·2 테스트.
2. 공개 확정되지 않은 날짜·장소가 카드에 그려지지 않는다 — Task 2 테스트.
3. 고른 모델이 목록에서 사라졌거나 404이면 기본 모델로 한 번 다시 불리고, 사용량은 실제로 쓴 모델 가격으로 기록된다 — Task 5 테스트.
4. 가격표에 없는 모델은 최고가로 월 한도가 계산된다 — Task 5 테스트.
5. 게시 완료된 글의 카드 이미지가 테마를 바꿔도 달라지지 않는다(게시물과 어긋나지 않게) — Task 2 테스트.

---

### Task 1: 카드 데이터 — 토큰, `layout`, `cardTheme`

**Files:**
- Create: `src/entities/post/model/card-tokens.ts`, `src/entities/post/model/card-layout.ts`(+테스트)
- Modify: `src/entities/post/model/schema.ts`(+테스트), `src/entities/event/model/schema.ts`(+테스트), `src/features/edit-event/ui/event-form.tsx`(+테스트), `src/entities/post/index.ts`, `src/entities/event/index.ts`

**Interfaces:**
- Produces:
  - `CARD_COLORS`, `BRAND_CYCLE: readonly ['blue','red','yellow','green']`, `accentOf(index: number): 'blue'|'red'|'yellow'|'green'`.
  - `CARD_LAYOUTS = ['cover','body','info','dday','cta','photoCover','photo','photoClosing'] as const`, `type CardLayout`.
  - `slideSchema`에 `layout: z.enum(CARD_LAYOUTS).optional()`, `highlight: z.string().optional()`(형광펜 어절).
  - `slideLayout(slide: Slide, index: number, total: number, isPhotoPost: boolean): CardLayout` — `layout`이 있으면 그 값, 없으면 위치 규칙(명세 §5.4).
  - `CARD_THEMES = ['buildWithAi','ioExtended','devfest'] as const`, `type CardTheme`, 행사 스키마 `cardTheme: z.enum(CARD_THEMES).default('buildWithAi')`, `CARD_THEME_LABELS`(「Build with AI」「I/O Extended」「DevFest」).
  - 행사 개요 「기본 정보」 패널에 라디오 묶음 「카드 테마」(fieldset/legend), 저장은 개요 구역.
- [ ] Step 1: 실패 테스트 — `slideLayout` 위치 규칙(일반 글 3장: cover/body/cta, 사진 글: photoCover/photo…/photoClosing, `layout` 있으면 그대로); `cardTheme` 없는 행사 → `buildWithAi`; 폼에서 테마 바꾸고 저장 → patch에 `cardTheme`.
- [ ] Step 2: FAIL 확인 → 구현 → PASS, test/typecheck/lint.
- [ ] Step 3: `git commit -m "feat(posts): 카드 틀과 행사 카드 테마 데이터 추가"`

### Task 2: 카드 렌더러 — 테마 프레임과 틀 8종

**Files:**
- Modify: `src/entities/post/ui/card-template.tsx`(테마·틀로 나눔; 파일이 커지면 `src/entities/post/ui/card/` 아래 테마별·틀별로 나눈다), `src/entities/post/api/render-card.server.tsx`, `app/api/cards/[postId]/[slide]/route.tsx`(+테스트)
- Create: `src/entities/post/model/card-facts.ts`(+테스트), `src/entities/post/ui/fit-font-size.ts`(+테스트), `public/fonts/Pretendard-Bold.otf`(+`LICENSE-Pretendard.txt` 확인)

**Interfaces:**
- Consumes: Task 1 전부.
- Produces:
  - `type CardFacts = { year?: string; dateLine?: string; timeLine?: string; venue?: string; audience?: string; capacity?: string; signup?: { hasLink: boolean; closes?: string }; dday?: number; eventName?: string; stats?: { label: string; value: string }[] }`.
  - `cardFacts(input: { event: Event | null; post: Post; survey: Survey | null; registeredCount: number | null }): CardFacts` — 공개 확정 값만 쓴다(`confirmedPublicInfo`). `stats`는 응답 수·전반 만족도·재참여 의향(설문), 신청 인원(티켓타코) 중 값이 있는 것.
  - `fitFontSize(text: string, steps: readonly [maxChars: number, px: number][]): number`.
  - `renderCardJpeg({ slide, index, total, theme, layout, facts, photoJpeg? })` — 사진 틀은 `photoJpeg`를 data URL `<img>`로 패널 안에 그린다.
  - 라우트: 행사의 `cardTheme`, 설문, 신청 인원을 읽어 `cardFacts`를 만든다. 사진 카드도 렌더러로 그린다(원본을 그대로 내보내지 않는다). 게시 완료 글은 지금처럼 오래 캐시한다.
- [ ] Step 1: 실패 테스트 — `cardFacts`: 미확정 날짜·장소는 빠진다(Review Focus 2), 설문 없으면 `stats`에 설문 값 없음; `fitFontSize` 경계값; 라우트: 예전 글·예전 행사(Review Focus 1)로 200 JPEG 1080×1350, 사진 카드가 렌더러를 거친다, 테마별·틀별로 렌더가 예외 없이 끝난다(8틀 × 3테마 스모크).
- [ ] Step 2: FAIL → 구현. 레이아웃은 견본(위 링크)과 명세 §5.2·§5.3을 따른다. Pretendard Bold는 공식 저장소 `orioncactus/pretendard` 릴리스의 OTF를 받는다(OFL, 라이선스 파일 확인).
- [ ] Step 3: 틀 8종 × 테마 3종을 `scripts/`의 임시 스크립트나 테스트로 PNG로 뽑아 직접 열어 보고, 견본과 크게 다른 곳을 고친다. 임시 파일은 커밋하지 않는다.
- [ ] Step 4: test/typecheck/lint PASS, `pnpm build`.
- [ ] Step 5: `git commit -m "feat(posts): 카드 테마 프레임과 카드 틀 8종 렌더링"`

### Task 3: 생성이 카드 틀을 고른다

**Files:**
- Modify: `src/entities/post/model/schema.ts`(생성 스키마), `src/features/generate-post/model/prompts.ts`(+테스트), `src/features/revise-post/model/prompts.ts`·`merge-revision.ts`(+테스트), `src/entities/post/model/checks.ts`(+테스트)

**Interfaces:**
- Produces:
  - 생성 슬라이드 스키마에 `layout`(사진 틀 제외 enum)과 `highlight`(선택). 사진 생성 스키마에 `photoCaptions: string[]`(사진 카드 설명 한 줄, 사진 순서).
  - `allowedLayouts(kind: PostKind, stage?: EventStage): CardLayout[]` — 행사 글: cover·body·info·cta, 카운트다운: dday·body·cta, 회고(사진 없음): cover·body·cta, 행사 없는 글: cover·body·cta.
  - 검사: 허용되지 않은 `layout`은 `body`로 바꾸고 「n번 카드 틀을 본문으로 바꿨습니다」를 남긴다. 사진 글 조립(`assemblePhotoContent`)은 사진 카드 `body`에 설명을, 표지·마무리에 `photoCover`·`photoClosing`을 넣는다.
  - AI 수정은 `layout`을 바꾸지 않는다(설계자 판단: 틀은 운영진이 글 상세에서 바꾼다).
- [ ] Step 1: 실패 테스트(프롬프트에 허용 틀 목록, 잘못된 틀 → body + 검사 문구, 사진 설명 조립, 수정 후 layout 유지) → 구현 → PASS.
- [ ] Step 2: `git commit -m "feat(posts): 글을 만들 때 카드마다 틀 고르기"`

### Task 4: 글 상세에서 카드 틀 바꾸기

**Files:**
- Modify: `src/features/review-post/ui/post-editor.tsx`(+테스트), 글 상세 E2E(`event-to-approval.spec.ts` 또는 새 spec)

**Interfaces:**
- Consumes: Task 1 `CARD_LAYOUTS`, Task 3 `allowedLayouts`.
- Produces: 카드마다 「카드 틀」 select(Radix `Select`, `aria-label`은 보이는 값을 포함: 「1번 카드 틀 표지」 규칙), 선택지는 허용 틀만, 사진 카드는 바꿀 수 없다. 저장은 기존 「수정 저장」. 라벨: 표지, 본문, 행사 정보, D-Day, 신청 안내.
- [ ] Step 1: 실패 테스트 → 구현 → PASS, E2E 1건(틀 바꾸고 저장 → 미리보기 이미지 주소가 바뀜).
- [ ] Step 2: `git commit -m "feat(posts): 글 상세에서 카드 틀 바꾸기"`

### Task 5: 작업별 모델과 가격표

**Files:**
- Create: `src/shared/lib/claude/pricing.ts`(+테스트), `src/shared/lib/claude/model-choice.ts`(+테스트)
- Modify: `src/shared/lib/claude/{client.server.ts,usage.ts,usage-repo.server.ts,index.ts}`(+테스트), `src/entities/settings/model/schema.ts`(+테스트), 호출기를 만드는 곳(`grep -rn createClaudeCaller src scripts app`)

**Interfaces:**
- Produces:
  - `PRICES: Record<string, { inputPerMTok: number; outputPerMTok: number; longPrompt?: { overTokens: number; inputPerMTok: number; outputPerMTok: number } }>`(명세 §5.3 값, 확인일 2026-11-29), `priceOf(model: string): { price; known: boolean }`(없으면 최고가).
  - `costUsd(model: string, u)` — 모델별 가격, Haiku 5.5 100K 초과 구간 반영, 웹 검색은 그대로.
  - `UsageLog`에 `model: string`(예전 기록은 `claude-opus-5-5`로 읽는다).
  - 설정 스키마 `claudeModels: { default: string | null; byKind: Partial<Record<UsageKind, string>> }` 기본값 `{ default: null, byKind: {} }`, `DEFAULT_MODEL = 'claude-opus-5-5'`.
  - `modelFor(kind: UsageKind, settings: ClaudeModelSettings): string`.
  - `FALLBACK_MODELS`(fallbacks 지원 확인: `claude-fable-5-2`, `claude-fable-5-1`, `claude-opus-5-5`, `claude-opus-5`, `claude-sonnet-5-5`) — 그 밖의 모델에는 `fallbacks`·beta를 보내지 않는다.
  - `effort`는 Task 6의 목록 캐시에 기능 정보가 있으면 지원 값으로 낮추고, 없으면 그대로 보낸다.
  - 호출기 deps에 `getModelSettings(): Promise<ClaudeModelSettings>`. 404(`Anthropic.NotFoundError`)나 기본 모델이 아닌 모델의 400(`Anthropic.BadRequestError`)이면 기본 모델로 한 번 다시 부르고 `console.error('Claude 모델 대체', { kind, model, error: e.name })`만 남긴다.
- [ ] Step 1: 실패 테스트 — 가격(알려진·모르는·Haiku 구간), `modelFor`, Review Focus 3·4, fallbacks 미지원 모델 요청에 `fallbacks` 없음, 예전 사용량 기록 읽기 → 구현 → PASS.
- [ ] Step 2: `git commit -m "feat(claude): 작업별 모델 선택과 모델별 가격 계산"`

### Task 6: 모델 목록과 설정 화면

**Files:**
- Create: `src/shared/lib/claude/models.server.ts`(+테스트), `app/api/claude/models/route.ts`(+테스트), `src/features/manage-settings/ui/model-form.tsx`(+테스트)
- Modify: `src/views/settings/ui/settings-page.tsx`(+테스트), `src/features/manage-settings/{index.ts,api/use-settings.ts}`, `firestore.rules`(+`tests/rules`: `system/claudeModels`는 클라이언트 읽기·쓰기 금지, `config/settings.claudeModels` 쓰기 허용), `docs/agents/development.md`(규칙이 생기면)

**Interfaces:**
- Produces:
  - `type ModelInfo = { id; displayName; createdAt; eligible: Record<UsageKind, boolean>; efforts: string[]; priceKnown: boolean }`.
  - `eligibility(capabilities): { base: boolean; image: boolean; efforts: string[] }` — base = structured_outputs && effort && thinking.adaptive; 행사 글은 image_input도 필요.
  - `listModels(deps: { anthropic; db; now: Date }): Promise<{ models: ModelInfo[]; fetchedAt: string; stale: boolean }>` — `system/claudeModels`가 24시간보다 오래됐으면 `anthropic.models.list()`로 갱신, 실패하면 저장된 목록 + `stale: true`.
  - `GET /api/claude/models` — `verifyOperator`, 응답 `{ models, fetchedAt, stale }`.
  - `ModelForm` — 설정 「자동화」 하위 화면의 `Panel` 「Claude 모델」. 「기본 모델」 select + 작업 종류 5개 select(첫 선택지 「기본 모델 따름」). 가격 미확인 모델 옆에 「가격 미확인」. 고른 모델이 목록에 없으면 「선택한 모델을 더 쓸 수 없습니다. 기본 모델로 부릅니다.」. 저장은 저장 바(`useSaveMember`). 목록 실패·`stale`이면 「모델 목록을 새로 받지 못했습니다. 저장된 목록을 보여 줍니다.」.
- [ ] Step 1: 실패 테스트(자격 판정, 24시간 캐시, 실패 시 저장 목록, 라우트 인증, 폼 저장·안내 문구, 규칙 테스트) → 구현 → PASS. `pnpm test:rules`.
- [ ] Step 2: `settings-limits.spec.ts` 또는 새 E2E로 「자동화」에서 모델을 바꾸고 저장(라우트는 `page.route`로 가짜 목록). `screens.spec.ts` 캡처 확인.
- [ ] Step 3: `firestore.rules`를 바꿨으므로 PR 본문에 「병합 뒤 `pnpm exec firebase deploy --only firestore:rules` 필요」를 적는다.
- [ ] Step 4: `git commit -m "feat(settings): Claude 모델 목록과 작업별 모델 설정"`

## Spec 대응표

| 명세 | Task |
| --- | --- |
| 카드 §3-1 테마 선택 | 1 |
| 카드 §3-2·§5.3 틀 8종 | 1, 2 |
| 카드 §3-3·§5.4 생성이 틀 고르기, 사실은 행사 정보 | 2, 3 |
| 카드 §3-4 글 상세에서 틀 바꾸기 | 4 |
| 카드 §3-5·§5.1 4색 순서·토큰 | 1, 2 |
| 카드 §5.5 렌더링·글꼴 | 2 |
| 모델 §3-1·§5.1 설정 저장·화면 | 5, 6 |
| 모델 §3-2·§3-3·§5.2 목록·자격 | 6 |
| 모델 §3-4·§5.3 가격 | 5 |
| 모델 §3-5 사용량에 모델 | 5 |
| 모델 §3-6·§5.4 대체 호출·fallbacks·effort | 5 |
