# 사진 여러 장 카드와 주제를 정한 기술 소식 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 후기 사진 카드 한 장에 사진 1·2·4장을 묶어 넣고, 「새 글 → 기술 소식」에 적은 주제로 원문을 검색해 글을 쓴다.

**Architecture:** 묶음은 행사 `review.photoCardSizes`에 두고 순수 함수 `groupPhotoCards`가 고른 사진을 카드 묶음으로 나눈다. 생성·조립·카드 경로는 그 묶음을 쓰고, 슬라이드는 첫 사진 `photo`와 나머지 `extraPhotos`를 가진다. 소식 주제는 글 `topic`에 두고 `runWeeklyNews` → `collectNews`로 넘긴다.

**Tech Stack:** Next.js App Router, Firebase Admin, zod, Satori(카드), Vitest, Playwright.

**Spec:** [사진 여러 장 카드·주제를 정한 기술 소식](../specs/2026-12-02-photo-cards-news-topic-design.md)

## Global Constraints

- 브랜치 `feat/photo-cards-news-topic`. 커밋은 `type(scope): 한국어 요약`, 명사형 끝, AI 작성 표기 없음, 경로 지정 `git add`.
- 커밋 전 바뀐 파일의 테스트와 `pnpm typecheck`, `pnpm lint`. 마지막 Task 뒤 `pnpm test` 전체.
- 저장 스키마는 느슨하게(기본값), 개수 제한은 폼·생성 코드에 둔다(「구현하며 정한 규칙」).
- 공개 저장소: 테스트 자료는 가상 데이터만 쓴다.
- 화면은 `src/shared/ui`와 디자인 토큰만 쓴다. FSD import 방향을 지킨다(`pnpm lint`의 steiger).

## Review Focus

1. 묶음이 없는 행사(`photoCardSizes: []`)와 예전 글(`extraPhotos` 없음)은 지금과 똑같이 동작한다 — Task 1·2·3 테스트.
2. 사진 카드는 8장을 넘지 않는다. 화면이 막고, 서버는 앞 8장만 쓴다 — Task 1·2·4 테스트.
3. `photoRefsOf`가 `extraPhotos`까지 돌려줘 사진 사용 표시·지우기·게시 뒤 정리가 묶음 사진을 빠뜨리지 않는다 — Task 1 테스트.
4. AI 수정·직접 편집이 `extraPhotos`를 지우지 않는다 — Task 1 테스트(`mergeRevision`).
5. 주제가 없으면 `collectNews` 요청(프롬프트·도구의 `allowed_domains`)이 지금과 같다. 주제가 있으면 `allowed_domains`가 없고 주제는 데이터 블록에 들어간다 — Task 5 테스트.

### Task 1: 묶음 모델과 슬라이드 스키마

**Files:**
- Modify: `src/entities/review-photo/model/schema.ts`, `selection.ts`(+테스트), `index.ts`
- Modify: `src/entities/post/model/schema.ts`(+`schema.test.ts`), `src/features/revise-post/model/merge-revision.test.ts`
- Modify: `src/entities/event/model/schema.ts`(+테스트), `factories.ts`

**Interfaces:**
- `MAX_SELECTED_PHOTOS = 20`, `MAX_PHOTO_CARDS = 8`, `PHOTO_CARD_SIZES = [1, 2, 4] as const`.
- `groupPhotoCards<T>(photos: T[], sizes: number[]): T[][]` — 고른 순서대로 `sizes`만큼 앞에서 채우고, 남은 사진은 한 장씩. 사진이 모자란 카드는 있는 만큼, 빈 카드는 만들지 않는다. 1·2·4가 아닌 값은 1로 본다.
- `toggleSelection(photos, id, sizes = [])`: 고르면 `groupPhotoCards` 결과가 `MAX_PHOTO_CARDS`를 넘을 때 빈 배열.
- 행사 `review.photoCardSizes: number[]`(기본 `[]`, 예전 문서도 읽힌다).
- 슬라이드 `extraPhotos: slidePhotoSchema.array().optional()`. `photoRefsOf`는 슬라이드마다 `[photo, ...extraPhotos]`.
- `assemblePhotoContent(g, cards: SlidePhoto[][])` — 카드마다 `photo = card[0]`, 나머지가 있으면 `extraPhotos`. `toPhotoDraft`는 그대로(카드 단위).

- [ ] **Step 1: 실패 테스트** — `groupPhotoCards`(빈 sizes, `[2,4]`에 사진 5장 → `[2,3]`, 사진 7장 → `[2,4,1]`, 잘못된 값), 8카드 초과 고르기 거부, `photoRefsOf` 순서, `assemblePhotoContent` 묶음, 예전 행사 문서 파싱, `mergeRevision`이 `extraPhotos` 유지.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS. 호출부(`run-generation.server.ts`, `review-photo-grid.tsx`)는 타입만 맞춘다(`assemblePhotoContent(d, photos.map((p) => [p]))`).
- [ ] **Step 3:** `git commit -m "feat(post): 사진 카드 묶음 모델과 슬라이드 추가 사진 필드 추가"`

### Task 2: 묶음으로 후기 글 만들기

**Files:** `src/features/generate-post/api/run-generation.server.ts`, `pipeline.server.ts`, `model/prompts.ts`(+각 테스트)

**Interfaces:**
- Consumes: Task 1 `groupPhotoCards`, `MAX_PHOTO_CARDS`, `assemblePhotoContent(g, cards)`.
- `PromptInput.photos`는 지금 그대로(고른 순서의 사진)이고 `photoCards?: number[]`(카드마다 장수)를 더한다. `prepareReviewPhotos`는 원본이 있는 사진으로 `groupPhotoCards(photos, event.review.photoCardSizes).slice(0, MAX_PHOTO_CARDS)`를 만들고, 그 카드에 든 사진만 `photos`로 쓴다. 고른 사진은 `MAX_SELECTED_PHOTOS`까지 읽는다.
- 프롬프트: `PHOTO_RULES`와 `draftPrompt`는 「카드 n: 사진 a·b」 목록을 알리고, `photoAlts`·`photoCaptions` 개수는 사진 카드 수와 같고 여러 장 카드의 대체 텍스트는 든 사진을 모두 설명한다고 쓴다. 묶음이 모두 1장이면 지금 문구와 뜻이 같다.

- [ ] **Step 1: 실패 테스트** — 묶음 `[2]`, 사진 3장 → 카드 2장(`extraPhotos` 1개), 프롬프트에 묶음 목록; 카드 9장이 되는 입력 → 앞 8장만, 뒤 사진은 이 글에 쓴다고 적지 않음; 묶음 없음 → 지금과 같은 결과.
- [ ] **Step 2:** FAIL → 구현 → PASS.
- [ ] **Step 3:** `git commit -m "feat(generate): 사진 카드 묶음으로 후기 글 생성"`

### Task 3: 여러 장 사진 카드 그리기

**Files:** `src/entities/post/ui/card/panels.tsx`, `parts.tsx`, `src/entities/post/api/render-card.server.tsx`, `app/api/cards/[postId]/[slide]/route.tsx`(+테스트)

**Interfaces:**
- `CardProps.photoSrcs?: string[]`(사진 카드의 모든 사진). 표지·마무리는 지금처럼 `photoSrc`.
- `renderCardJpeg({ ..., photoJpeg?, extraPhotoJpegs?: Buffer[] })`.
- 카드 경로: 슬라이드의 `photo`와 `extraPhotos`를 모두 읽고 하나라도 없으면 404.
- `PhotoCard` 배치: 1장 지금 그대로, 2장 위아래, 3장 위 하나·아래 둘, 4장 2×2. 간격 16px, 둥근 모서리는 `Photo` 값.

- [ ] **Step 1: 실패 테스트** — 카드 경로가 추가 사진을 읽어 넘김, 추가 사진 하나가 없으면 404, 예전 슬라이드는 그대로.
- [ ] **Step 2:** FAIL → 구현 → PASS. 테마 2종 × 사진 1~4장 PNG를 뽑아 직접 열어 본다(Satori absolute·fragment 규칙).
- [ ] **Step 3:** `git commit -m "feat(card): 사진 카드에 여러 장 배치 추가"`

### Task 4: 「사진 카드」 묶음 화면

**Files:** `src/features/upload-review-photos/ui/review-photo-grid.tsx`(+테스트), 필요하면 같은 슬라이스 `ui/photo-cards.tsx`; 행사 저장 함수(`src/entities/event/api/event-repo.ts`의 기존 갱신 헬퍼를 찾아 쓰고 없으면 `updateReviewPhotoCards(db, eventId, sizes)`를 더한다).

**Interfaces:**
- Consumes: Task 1 `groupPhotoCards`, `MAX_PHOTO_CARDS`, `PHOTO_CARD_SIZES`, `toggleSelection(…, sizes)`.
- 고른 사진이 있으면 「사진 카드」 목록: 카드마다 미리보기와 「1장·2장·4장」 선택(공용 UI의 단일 선택 컴포넌트를 찾아 쓴다). 바꾸면 `review.photoCardSizes`를 그 카드 위치까지 채워 저장한다(앞 카드 값이 없으면 1).
- 묶음을 바꿔 사진 카드가 8장을 넘으면 저장하지 않고 「사진 카드는 8장까지입니다. 묶음을 늘리거나 사진을 빼 주세요」. 고르기도 같은 이유면 같은 문구.
- 안내 문구의 「8장까지」는 `MAX_SELECTED_PHOTOS`를 따른다.
- 명세 §5.1의 「후기 글 만들기를 막는다」는 「고르기·묶음 변경을 막고 서버는 앞 8장만 쓴다」로 고치고 설계자 판단으로 표시한다.

- [ ] **Step 1: 실패 테스트** — 묶음 표시, 「2장」 선택 시 저장 인자, 8장 초과 거부와 문구, 키보드로 선택 가능.
- [ ] **Step 2:** FAIL → 구현 → PASS. 브라우저(에뮬레이터)로 열어 고르기·묶기와 390px 폭을 확인하고 캡처한다.
- [ ] **Step 3:** `git commit -m "feat(photos): 후기 사진 카드 묶음 화면 추가"`

### Task 5: 주제를 정한 기술 소식

**Files:** `src/entities/post/model/schema.ts`, `src/features/generate-post/api/request-generation.server.ts`(+테스트), `src/features/create-post/ui/new-post-form.tsx`(+테스트), `src/features/collect-news/api/collect-news.server.ts`·`run-weekly-news.server.ts`(+테스트), `src/features/generate-post/api/run-generation.server.ts`, `scripts/run-generation.ts`

**Interfaces:**
- 글 `topic?: string`. 요청 본문 `topic`(200자 이하, 기술 소식에서만 받는다. 다른 종류면 400).
- `runWeeklyNews(deps, now, { onDemand, instruction, topic })` → `collectNews(caller, { domains, since, topic })`.
- `collectNews`: `topic`이 없으면 지금과 같다. 있으면 프롬프트가 `fence('topic', topic)`의 원문을 찾고, 도구에 `allowed_domains`를 넣지 않고, 발행일 하한(`since`)을 검사하지 않는다(상한·발행일 형식 검사는 유지). `hostAllowed` 검사도 하지 않는다.
- 주제로 못 찾으면 `skipped-no-topic`이고 `runGeneration`이 「적은 주제로 원문을 찾지 못했습니다. 주제를 바꾸거나 주제 칸에 원문 링크를 함께 적어 주세요」로 실패시킨다(주제가 없으면 지금 문구).
- 「새 글」: 기술 소식일 때 「주제 (선택)」 칸, 예시 「예: 피클앱 내 미니앱 만들기」, 종류 설명 문구는 명세 §6.1.

- [ ] **Step 1: 실패 테스트** — Review Focus 5; 주제 실패 문구; 폼이 `topic`을 보냄; 요청 검증(200자 초과·다른 종류 400).
- [ ] **Step 2:** FAIL → 구현 → PASS. 브라우저로 「새 글 → 기술 소식」 화면을 확인한다.
- [ ] **Step 3:** `git commit -m "feat(news): 새 글 기술 소식에 주제 입력과 주제 검색 추가"`

### Task 6: 문서

- `CONTEXT.md` 「후기 사진」의 「1~8장」을 고른 사진 20장·사진 카드 8장으로 고친다. 명세 상태를 「승인」으로 둔다(이미 했으면 건너뛴다).
- `git commit -m "docs(context): 후기 사진 카드 묶음 용어 갱신"`

## Spec 대응표

| 명세 | Task |
| --- | --- |
| §5.1 묶음 정하기 | 1, 4 |
| §5.2 데이터 | 1 |
| §5.3 생성 | 2 |
| §5.4 카드 그리기 | 3 |
| §5.5 수정·편집 | 1 |
| §6 주제를 정한 기술 소식 | 5 |
