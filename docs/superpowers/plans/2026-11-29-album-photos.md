# 앨범 공유 링크에서 후기 사진 고르기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 행사에 저장된 구글 포토 앨범 공유 링크의 사진만 보여 주고, 운영진이 고른 사진을 후기 사진으로 가져온다.

**Architecture:** 서버는 공유 페이지를 읽어 사진 목록을 만들고(`parseSharedAlbum`), 고른 사진 한 장의 1080×1350 JPEG를 대신 받아 돌려준다. 저장은 브라우저가 기존 「사진 올리기」 경로(`compressPhoto` → `uploadPhoto`)로 한다. 비공식 데이터 위치는 파서 한 모듈에만 둔다.

**Tech Stack:** Next.js App Router 라우트, Firebase Admin(행사 읽기), zod, Vitest, Playwright + 가짜 서버.

**Spec:** [앨범에서 후기 사진 고르기](../specs/2026-11-29-album-photos-design.md)

## Global Constraints

- 브랜치 `feat/photos-picker`. 커밋은 `type(scope): 한국어 요약`, 명사형 끝, AI 작성 표기 없음, 경로 지정 `git add`. `.gitignore`·`mise.toml`은 건드리지 않는다.
- 커밋 전 `pnpm test`, `pnpm typecheck`, `pnpm lint`. E2E는 `JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home firebase emulators:exec --only auth,firestore --project demo-newsroom "pnpm exec tsx scripts/seed-emulator.ts && pnpm exec playwright test tests/e2e/<file>"`.
- 공개 저장소: 테스트 자료에 실제 앨범 링크, `key`, `lh3` 사진 주소를 넣지 않는다. 가짜 id·가짜 주소로 만든 축소 HTML을 쓴다.
- 로그에는 행사 id, 결과, 오류 이름, 장수만 남긴다. 앨범 링크·`key`·사진 주소는 남기지 않는다.
- 허용 호스트: 링크 `photos.app.goo.gl`, `photos.google.com`(경로 `/share/`), 사진 `lh3.googleusercontent.com`. 모두 `https`. 리다이렉트는 최대 3번, 각 외부 요청 10초 제한, 공유 페이지 5MB·사진 2MB 상한.
- E2E용 주소 바꾸기는 `NEXT_PUBLIC_USE_EMULATORS=1`일 때만 `GOOGLE_PHOTOS_TEST_ORIGIN`을 따른다(`githubApiUrl` 방식). 그 밖에는 위 호스트로 고정한다.
- 화면은 「차분한 작업 도구」 토큰과 `src/shared/ui`만 쓴다. 「구현하며 정한 규칙」(sr-only, 버튼 하나만 강조, 로딩·빈·오류 상태 캡처)을 지킨다.
- 슬라이스: 모두 `src/features/upload-review-photos` 안에 둔다(가져오기는 올리기의 다른 입구다). 라우트는 `app/api/events/[id]/album-photos/`.

## Review Focus

1. 화면이 보낸 사진 id가 앨범에 없으면 404이고, 서버는 다른 주소로 요청하지 않는다 — Task 2 테스트.
2. 짧은 링크가 `photos.google.com/share/` 밖으로 리다이렉트하면 거부한다 — Task 1 테스트.
3. 공유 페이지 구조가 바뀌어 데이터를 못 찾으면 `AlbumParseError`이고 화면은 「앨범을 읽지 못했습니다…」를 보인다 — Task 1·3 테스트.
4. 남은 자리(30장 − 올린 장수)보다 많이 고를 수 없다 — Task 3 테스트.
5. 받은 사진이 `image/jpeg`가 아니면(동영상 등) 건너뛰고 「n장은 사진이 아니어서 건너뛰었습니다」를 알린다 — Task 2·3 테스트.

---

### Task 1: 공유 앨범 읽기

**Files:**
- Create: `src/features/upload-review-photos/model/parse-shared-album.ts`, `parse-shared-album.test.ts`, `src/features/upload-review-photos/api/shared-album.server.ts`, `shared-album.server.test.ts`, `src/features/upload-review-photos/model/__fixtures__/shared-album.html`(가짜 축소본)
- Modify: `src/shared/config/env.server.ts`(+테스트)

**Interfaces:**
- Produces:
  - `type AlbumPhoto = { id: string; baseUrl: string; width: number; height: number }`
  - `class AlbumParseError extends Error`
  - `parseSharedAlbum(html: string): { photos: AlbumPhoto[]; hasMore: boolean; skipped: number }` (사진 모양이 아닌 항목은 건너뛰고 센다. 2026-11-29 Task 1 검토 반영) — `AF_initDataCallback` `ds:1`의 `[1]`(항목), 항목 `[0]` id, `[1][0..2]` baseUrl·width·height, `[2]` 다음 페이지 토큰(비어 있지 않으면 `hasMore: true`). 못 찾으면 `AlbumParseError`. 「비공식 구조, 2026-11-29 실측」 주석.
  - `isAlbumLink(url: string): boolean`
  - `fetchSharedAlbum(albumUrl: string, deps?: { fetch?: typeof fetch }): Promise<{ photos: AlbumPhoto[]; hasMore: boolean; skipped: number }>` — 짧은 링크는 `redirect: 'manual'`로 따라가며 `User-Agent: curl/8`(실측: 브라우저 UA는 JS 중간 페이지를 받는다)을 보낸다. 공유 페이지는 `Accept-Language: ko`로 받는다.
  - `googlePhotosOrigin(kind: 'link' | 'share' | 'image'): string`(env.server) — 평소 고정 주소, 에뮬레이터에서만 `GOOGLE_PHOTOS_TEST_ORIGIN`.

- [ ] **Step 1: 실패 테스트** — 파서: 가짜 축소본에서 사진 3개와 `hasMore: false`; 토큰이 있는 축소본은 `hasMore: true`; `ds:1`이 없거나 모양이 다르면 `AlbumParseError`. `isAlbumLink`: 두 호스트 통과, `http://`·다른 호스트·`photos.google.com/u/0/` 거부. `fetchSharedAlbum`: 302 → 302 → 200 따라감; `photos.google.com/share/` 밖으로 가면 거부; 4번째 리다이렉트 거부; 5MB 넘으면 거부; 제한 시간 신호(`AbortSignal.timeout`)를 넘김. env: 에뮬레이터가 아니면 override 무시.
- [ ] **Step 2:** 실행 → FAIL.
- [ ] **Step 3:** 구현.
- [ ] **Step 4:** `pnpm test`·typecheck·lint PASS.
- [ ] **Step 5:** `git commit -m "feat(photos): 구글 포토 공유 앨범 목록 읽기"`

### Task 2: 앨범 라우트

**Files:**
- Create: `app/api/events/[id]/album-photos/route.ts`(+`route.test.ts`), `app/api/events/[id]/album-photos/[photoId]/route.ts`(+`route.test.ts`)
- Modify: 명세 §5.1 「가져오기」를 아래 방식으로 고치고 「설계자 판단」으로 표시한다.

**Interfaces:**
- Consumes: Task 1 `fetchSharedAlbum`, `AlbumParseError`, `googlePhotosOrigin`; `verifyOperator`; 서버에서 행사 문서를 읽는 기존 헬퍼(`grep -rn "collection('events')\|doc('events" src --include=*.server.ts`로 찾아 쓴다).
- Produces:
  - `GET /api/events/[id]/album-photos` → `200 { photos: { id: string; thumbUrl: string }[]; hasMore: boolean }` (`thumbUrl = baseUrl + '=w300-h375-c'`). 앨범 링크 없음 400 「행사에 구글 포토 앨범 링크가 없습니다」, 파싱 실패 502 `{ error: 'album_unreadable' }`, 그 밖 외부 실패 502.
  - `GET /api/events/[id]/album-photos/[photoId]` → 앨범을 다시 읽어 그 id의 `baseUrl + '=w1080-h1350-c'`를 받아 `image/jpeg` 바이트로 응답(`Cache-Control: private, no-store`). id 없음 404, 응답이 `image/jpeg`가 아니면 415 `{ error: 'not_photo' }`, 2MB 초과 502.
  - 명세 §5.1 변경: 저장은 서버가 아니라 브라우저가 기존 `compressPhoto`·`uploadPhoto`로 한다(설계자 판단: 저장 형식·보안 규칙·정리 작업을 그대로 쓰고 Vercel 응답 마감을 사진 한 장 단위로 나눈다).

- [ ] **Step 1: 실패 테스트** — 운영진 아님 401/403; 링크 없음 400; 목록 200 모양; 파싱 실패 502 `album_unreadable`; Review Focus 1: 없는 id 404이며 사진 fetch를 부르지 않음; 사진 받을 때 호스트가 `lh3.googleusercontent.com`(또는 테스트 origin)인지 확인; `image/png`·`video/mp4` → 415; 로그 호출 인자에 링크·주소가 없음.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS. typecheck·lint.
- [ ] **Step 3:** `git commit -m "feat(photos): 앨범 사진 목록과 사진 받기 라우트 추가"`

### Task 3: 「앨범에서 고르기」 화면과 E2E

**Files:**
- Create: `src/features/upload-review-photos/ui/album-picker.tsx`(+`album-picker.test.tsx`), `tests/e2e/album-photos.spec.ts`, `tests/e2e/google-photos-stub.mjs`
- Modify: `src/features/upload-review-photos/ui/review-photo-grid.tsx`(+테스트), `playwright.config.ts`(가짜 서버, `GOOGLE_PHOTOS_TEST_ORIGIN`), 필요하면 `scripts/seed-emulator.ts`(전용 id 행사), `tests/e2e/screens.spec.ts`, `docs/agents/development.md`(교훈이 생기면)

**Interfaces:**
- Consumes: Task 2 라우트, 기존 `compressPhoto`, `uploadPhoto`, `getIdTokenOrThrow`, `Dialog`(`src/shared/ui/dialog.tsx`), `MAX_PHOTOS_PER_EVENT`.
- Produces: `AlbumPicker({ eventId, hasAlbum, room, onImport, onImportingChange }: { eventId: string; hasAlbum: boolean; room: number; onImport: (files: File[]) => Promise<void>; onImportingChange?: (importing: boolean) => void })`. 가져오는 동안 그리드의 「사진 올리기」를 막고, 올리는 동안 「앨범에서 고르기」를 막는다(Task 3 검토 반영). 두 라우트는 `maxDuration = 60`이다. `ReviewPhotoGrid`는 `upload(files)`를 `onImport`로 넘기고, `hasAlbum`은 행사의 `review.albumUrl`로 정한다(그리드가 이미 그 값을 받지 않으면 위젯에서 prop으로 넘긴다).

문구(그대로 쓴다):
- 버튼 「앨범에서 고르기」(outline). 앨범 링크가 없으면 막힌 상태(`aria-disabled`)와 도움말 「「구글 포토 앨범 링크」를 저장하면 쓸 수 있습니다.」
- 대화상자 제목 「앨범에서 고르기」, 설명 「행사 앨범의 사진입니다. {room}장까지 고를 수 있습니다.」
- 불러오는 중 「앨범을 불러오는 중입니다」, 빈 앨범 「앨범에 사진이 없습니다.」, `hasMore` 「앨범의 처음 {n}장만 보입니다. 나머지는 「사진 올리기」를 써 주세요.」
- 읽기 실패 「앨범을 읽지 못했습니다. 앨범이 링크 공유로 열려 있는지 확인하고, 안 되면 「사진 올리기」를 써 주세요.」
- 버튼 「가져오기」(primary, 고른 수 0이면 막힘)·「취소」. 진행 「{i}/{n}장 가져오는 중」. 건너뜀 「{k}장은 사진이 아니어서 건너뛰었습니다.」, 받기 실패 「{k}장은 받지 못했습니다. 다시 시도해 주세요.」(구현 중 더함). 결과는 기존 「사진 {done}장을 올렸습니다.」를 그대로 쓴다.
- 사진 칸은 체크 가능한 버튼(`aria-pressed`)이고 이름은 sr-only 「사진 {i}」. 남은 자리를 채우면 나머지는 막힌다.

- [ ] **Step 1: 실패 테스트** (`album-picker.test.tsx`) — 링크 없으면 막힘+도움말; 목록 표시; Review Focus 4: `room=2`에서 세 번째 선택 불가; 「가져오기」 → 각 id로 라우트 호출 → `onImport`에 JPEG `File` 배열; 415 응답은 건너뛰고 건너뜀 문구; `album_unreadable` → 읽기 실패 문구; `hasMore` 문구.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS.
- [ ] **Step 3: E2E** — 가짜 서버가 짧은 링크 302 → 공유 페이지(가짜 축소본, 사진 3장) → 사진 주소(작은 1080×1350 JPEG 하나와 `video/mp4` 하나)를 준다. 전용 id 행사(앨범 링크를 가짜 서버 주소로)에서 「후기」 탭 → 「앨범에서 고르기」 → 2장 고름 → 「가져오기」 → 사진 1장 올라가고 1장 건너뜀 문구. `afterAll`에서 행사·사진 정리. `screens.spec.ts`에 대화상자 열린 상태 1280·390 캡처를 더하고 직접 열어 본다.
- [ ] **Step 4:** `pnpm test`·typecheck·lint, 바뀐 E2E·`screens.spec.ts`·`a11y.spec.ts` PASS.
- [ ] **Step 5:** `git commit -m "feat(photos): 행사 앨범에서 후기 사진 고르기"`

### Task 4: 고른 사진 표시와 크게 보기(명세 §9)

**Files:**
- Create: `src/features/upload-review-photos/ui/photo-viewer.tsx`(+`photo-viewer.test.tsx`)
- Modify: `app/api/events/[id]/album-photos/route.ts`(+테스트, `viewUrl`), `src/entities/review-photo/api/photo-repo.ts`(`readPhotoFull`), `album-picker.tsx`·`review-photo-grid.tsx`(+테스트)

**Interfaces:**
- Produces: `PickedMark({ order }: { order: number })`, `pickedTileClass(on: boolean): string`, `PhotoViewer({ open, onOpenChange, index, total, name, picked, canPick, onToggle, onMove, children })`, `readPhotoFull(ref: SlidePhoto): Promise<Uint8Array | null>`. 목록 응답 사진은 `{ id, thumbUrl, viewUrl }`이다.

문구(그대로 쓴다): 단추 「크게 보기」(sr-only로 「사진 {i} 크게 보기」), 큰 보기의 「이전」·「다음」·「고르기」/「고르기 풀기」, 위치 「{i} / {n}」, 원본을 읽는 동안 미리보기를 보인다.

- [ ] **Step 1: 실패 테스트** — 고른 칸에 배지 번호; 「크게 보기」로 큰 보기 열림; 「다음」·→ 키로 넘김; 큰 보기의 「고르기」가 칸 선택과 같게 바뀜; 더 고를 수 없으면 「고르기」 막힘; 목록 응답의 `viewUrl`.
- [ ] **Step 2:** FAIL 확인 → 구현 → PASS.
- [ ] **Step 3:** `pnpm test`·typecheck·lint, `screens.spec.ts`(album-picker, 큰 보기 캡처)·`a11y.spec.ts` PASS, 캡처를 직접 열어 본다.
- [ ] **Step 4:** `git commit -m "feat(photos): 고른 사진 표시를 키우고 크게 보기 추가"`

## Spec 대응표

| 명세 | Task |
| --- | --- |
| §3-1 버튼·앨범 링크 있을 때만 | 3 |
| §3-2 목록·미리보기 격자 | 1, 2, 3 |
| §3-3 같은 형식 저장 | 2(명세 변경), 3 |
| §3-4 남은 장수까지 | 3 |
| §3-5 읽기 실패 안내 | 1, 2, 3 |
| §5.1 링크는 저장된 문서에서, id만 받음 | 2 |
| §5.2 제한 시간·로그 | 1, 2 |
| §5.3 깨졌을 때 | 1, 2, 3 |
| §8-1 100장 초과 | 1(`hasMore`), 3 |
| §8-2 동영상 | 2(415), 3 |
| §9 고른 사진 표시·크게 보기 | 4 |
