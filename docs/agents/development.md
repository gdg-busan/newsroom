# 개발 방식

기능 추가, 동작 변경, 버그 수정은 아래 순서로 진행한다. 공통 기술 제약은 [구현 계획](../superpowers/plans/2026-11-28-newsroom-mvp.md)의 ‘Global Constraints’가 정본이다.

## 순서

1. **요구 정리:** 사용자의 목적을 먼저 확인하고, 만들 방식은 선택지와 추천안을 함께 제시해 사용자가 고르게 한다.
2. **설계 명세 갱신:** [설계 명세](../superpowers/specs/2026-11-28-newsroom-design.md)에 목표·범위·제약을 쓰고 사용자 결정은 날짜와 함께 남긴다(`2026-11-28 사용자 결정: …`). 구현자가 정한 값은 「설계자 판단」으로 표시한다. 사용자가 승인한 뒤에 구현을 시작한다.
3. **구현 계획 Task:** 구현 계획에 Task를 더한다. Task마다 파일, 넘겨받고 넘겨줄 인터페이스(이름·타입), 실패하는 테스트, 검증 명령, 커밋 메시지를 쓴다. 실행 순서가 바뀌면 Task 머리에 적는다.
4. **Task 구현:** Task 하나를 새 구현자가 맡는다. 테스트를 먼저 쓰고 실패를 확인한 뒤 구현해서 통과시킨다. 실패·통과 기록은 보고서에 남긴다.
5. **Task 검토:** 구현자가 아닌 검토자가 Task 요구사항과 diff를 보고 명세 준수와 코드 품질을 판정한다. 검토자에게는 구현자의 결론이 아니라 요구사항·diff·검증 결과를 준다.
6. **수정 라운드:** Critical·Important 지적은 같은 구현자가 고치고, 검토자가 그 수정 diff만 다시 본다. 다섯 번을 넘기면 근거를 남기고 판단한다. Minor는 기록해 두고 전체 검토에서 정리한다.
7. **완료와 push:** Task가 검토를 통과하면 작업 브랜치를 push한다. 모든 Task가 끝나면 브랜치 전체를 한 번 더 검토한 뒤 PR을 만든다.

명세와 계획이 다르면 명세를 따르고, 그 판단을 명세나 계획에 기록한다.

### Claude Code와 Codex

이 절차와 규칙은 도구와 관계없이 같다. `AGENTS.md`가 정본이고 Claude Code는 `CLAUDE.md`(`@AGENTS.md`)로 같은 내용을 읽는다. 도구 전용 설정에만 의존하는 규칙은 두지 않는다. 강제해야 하는 규칙은 lefthook·Biome·steiger·테스트·CI로 막는다.

| 단계 | Claude Code | Codex |
| --- | --- | --- |
| 요구 정리 | `superpowers:brainstorming` | 같은 기준으로 직접 진행한다. 선택지와 추천안을 보여 주고 사용자가 고르게 한다. |
| 계획 Task | `superpowers:writing-plans` | 계획의 기존 Task 형식(Files·Interfaces·Steps·커밋 메시지)을 그대로 따라 쓴다. |
| 구현·검토 | `superpowers:subagent-driven-development`(Task마다 구현 하위 에이전트, 별도 검토 하위 에이전트) | 하위 에이전트를 쓸 수 있으면 같은 구조로 나눈다. 없으면 직접 구현한 뒤, 새 세션이나 다른 에이전트에 요구사항·diff·검증 결과만 넘겨 검토를 받는다. 구현한 맥락으로 스스로 검토를 대신하지 않는다. |

- 구현 계획 머리의 `REQUIRED SUB-SKILL` 줄은 Claude Code용 안내다. Codex는 위 표의 방식으로 같은 결과(Task별 TDD, 독립 검토, 수정 라운드)를 낸다.
- 진행 상황의 정본은 git 이력, 원격 브랜치, PR이다. 도구가 남기는 로컬 기록(`.superpowers/` 등, git 제외)은 다른 도구가 읽지 못하므로, Task를 끝낼 때마다 커밋하고 push해서 다른 도구가 이어받을 수 있게 한다. 검토에서 미룬 지적과 판단 근거는 PR 본문이나 이슈에 남긴다.
- 에뮬레이터 테스트(`pnpm test:rules`, `pnpm test:e2e`)는 Java 21이 필요하다. 기본 JDK가 다르면 `JAVA_HOME=$(brew --prefix openjdk@21)/libexec/openjdk.jdk/Contents/Home`을 붙여 실행한다.

## 문서 함께 고치기

동작·범위·인터페이스·화면·명령·환경 변수가 바뀌면 같은 작업 안에서 관련 문서도 고친다. 커밋하기 전에 아래 문서에서 바뀐 내용을 찾아 맞춘다.

- 설계 명세([편집실](../superpowers/specs/2026-11-28-newsroom-design.md), [회의 Calendar 초대](../superpowers/specs/2026-11-29-meeting-calendar-design.md), [후기 재료·만족도](../superpowers/specs/2026-11-29-event-review-design.md), [화면 개편 「차분한 작업 도구」](../superpowers/specs/2026-11-29-calm-workspace-design.md), [기본 문체 기준](../superpowers/specs/2026-11-29-voice-guide-design.md), [앨범에서 후기 사진 고르기](../superpowers/specs/2026-11-29-album-photos-design.md), [카드 테마](../superpowers/specs/2026-11-29-card-themes-design.md), [Claude 모델 설정](../superpowers/specs/2026-11-29-claude-model-settings-design.md), [사진 여러 장 카드·주제를 정한 기술 소식](../superpowers/specs/2026-12-02-photo-cards-news-topic-design.md)): 동작·범위·결정이 바뀌었을 때
- 구현 계획([MVP](../superpowers/plans/2026-11-28-newsroom-mvp.md), [화면 개편](../superpowers/plans/2026-11-28-editorial-redesign.md), [회의 Calendar 초대](../superpowers/plans/2026-11-29-meeting-calendar.md), [후기 재료·만족도](../superpowers/plans/2026-11-29-event-review.md), [화면 개편·문체 기준](../superpowers/plans/2026-11-29-calm-workspace-voice.md), [앨범에서 후기 사진 고르기](../superpowers/plans/2026-11-29-album-photos.md), [카드 테마·모델 설정](../superpowers/plans/2026-11-29-card-themes-model-settings.md), [사진 여러 장 카드·주제를 정한 기술 소식](../superpowers/plans/2026-12-02-photo-cards-news-topic.md)): Task 내용·인터페이스·실행 순서가 바뀌었을 때. 끝의 ‘Spec 대응표’도 맞춘다. 새 기능 묶음은 새 명세·계획 파일로 만들고 여기에 링크한다.
- `docs/agents/*.md`, `AGENTS.md`: 개발 절차·규칙·이슈 기준이 바뀌었을 때
- `README.md`, `.env.example`: 설치·실행 명령이나 환경 변수가 바뀌었을 때

지금 동작과 맞지 않게 된 문장은 고치거나 지운다. 문서만 바꾼 커밋은 `docs(scope): …`로 따로 둔다.

### 규칙 갱신

검토 지적, 장애, 외부 서비스 확인에서 다음 작업에도 적용할 교훈이 나오면 그 작업 안에서 아래 「구현하며 정한 규칙」에 한 줄로 더한다. 같은 실수가 두 번 나왔거나 사용자가 방식을 바로잡았으면 반드시 더한다. 규칙에는 근거(Task 번호, PR, 날짜)를 괄호로 붙이고, 더는 맞지 않는 규칙은 지운다. 개발 절차 자체가 바뀌면 이 문서의 「순서」를 고치고 `AGENTS.md`의 안내도 맞춘다.

## 브랜치와 커밋

- `main`은 보호 브랜치다. 작업은 `feat/…`, `fix/…`, `docs/…` 브랜치에서 하고 PR로 합친다. PR 생성, merge, 배포는 사용자 확인을 받은 뒤 한다.
- 커밋 메시지는 `type(scope): 한국어 요약`이다. 요약은 명사형으로 끝내고 마침표를 찍지 않는다. AI 작성 표기(`Co-Authored-By` 등)는 넣지 않는다. lefthook `commit-msg`의 `conventional-subject`·`no-ai-attribution` 검사가 제목 형식과 AI 작성 표기를 확인한다.
- `git add`는 경로를 지정해서 한다. lefthook의 커밋 전 검사(biome, typecheck)를 통과시켜 커밋한다.

## 구현 기준

- **구조:** Feature-Sliced Design. Next.js 라우트는 루트 `app/`에 두고 `src/` 계층을 `app → views → widgets → features → entities → shared` 방향으로만 import한다. 기능끼리 필요한 것은 위 계층(위젯)에서 연결하거나 엔티티로 내린다. `pnpm lint`의 steiger가 이 규칙을 검사한다.
- **서버 코드:** 서버 전용 모듈은 `*.server.ts`로 쓴다. GitHub Actions 스크립트도 이 모듈을 가져다 쓰므로, 클라이언트 Firebase와 클라이언트 환경 변수는 처음 호출할 때 초기화한다(`getDb()`, `getClientAuth()`, `getClientEnv()`).
- **화면:** [「차분한 작업 도구」 명세](../superpowers/specs/2026-11-29-calm-workspace-design.md) §5의 디자인 토큰과 `src/shared/ui` 컴포넌트만 쓴다. 상태 표시는 `PostStatusTag`, 행사 색은 `EVENT_TONES`를 쓴다. 접근성 기준은 [편집실 명세](../superpowers/specs/2026-11-28-newsroom-design.md) §11.1이다.
- **데이터 경계:** SNS 생성 재료에는 공개 확정 정보만 넘긴다. 공개 저장소이므로 코드·테스트·문서·이슈에는 가상 데이터만 쓴다.
- **Claude 호출:** `@/shared/lib/claude`의 호출기를 통해서만 부른다. 사용량 기록과 월 한도 확인이 그 안에 있다.

## 구현하며 정한 규칙

Task 1~20 검토와 배포에서 나온 규칙이다. 새 교훈은 「규칙 갱신」에 따라 이곳에 더한다.

### 구조

- 기능 슬라이스끼리 import하지 않는다. 엔티티 사이 참조는 FSD `@x` 공개 API(`entities/event/@x/post.ts`)를 쓰고, 기능끼리 필요한 동작은 콜백 prop이나 `deps` 주입으로 위 계층(위젯, 라우트, `scripts/`)에서 연결한다. 여러 기능이 쓰는 순수 로직은 엔티티로 내린다(Task 6·7·9·19).
- 다른 슬라이스의 테스트가 가져다 쓰는 테스트 도우미도 공개 API 규칙을 받는다. 서버 전용이면 `*.server.ts`로 이름 짓는다(Task 17). 두 기능 이상의 테스트가 쓰는 도우미는 `src/shared/lib`로 올린다(`fakeFirestore` → `@/shared/lib/firebase/fake-firestore.server`, Task 31).
- 삭제 확인처럼 같은 상호작용이 세 곳 이상이면 `src/shared/ui`로 올려 모두 그것을 쓴다(`ConfirmAction`, Task 22).
- 카드(Satori)에서 absolute 도형은 바로 위 `div`의 자식으로 둔다. fragment(`<>`)나 fragment를 돌려주는 컴포넌트 안에 두면 `right` 위치가 왼쪽으로 잡히고, flex 열 안의 fragment는 자식이 가로로 놓인다. 틀·테마를 고치면 틀 × 테마를 PNG로 뽑아 직접 열어 본다(2026-11-29 카드 테마 Task 2).
- 스타일 금지 검사(`no-generic-styles.test.ts`)는 줄 글자로 찾으므로 `dark:` 같은 객체 키도 걸린다. 키 이름을 바꾼다(`onInk`, 2026-11-29 카드 테마 Task 2).

### 데이터와 동시성

- 저장 데이터 스키마(zod)는 느슨하게 두고 길이·개수 제한은 입력 폼과 검사(`runChecks`)에 둔다. 저장 스키마에 제한을 걸면 예전 데이터 한 건이 전체 기능을 멈춘다(Task 7·12).
- 저장 문서의 중첩 객체는 필드마다 기본값을 둔다. 서버 경로가 객체의 일부 필드만 써도 읽기가 실패하지 않아야 한다. 행사 `review`에 `sheetUrl`만 저장되자 행사 목록 구독이 모두 실패해 운영 화면이 멈췄다(2026-11-29 PR #11 배포 후 장애).
- 저장 문서의 중첩 객체에 필드를 더하면, 그 객체를 폼 값으로 통째로 저장하는 경로가 새 필드를 지우지 않는지 확인한다. 행사 「회고」 저장(`saveSection` → `saveEvent`의 `batch.set`)이 폼의 `review`(링크 두 개)로 덮어 `review.photoCardSizes`가 지워질 뻔했다. 병합(`{ ...base.review, ...review }`)하고 회귀 테스트를 둔다(2026-12-02 사진 카드 Task 1).
- 글자 수·개수 한도는 `effectiveLimits(settings)`로만 읽는다(저장값이 범위 밖이면 항목별로 기본값). 폼과 서버 검증이 같은 값을 읽게 하고, 상수는 `DEFAULT_LIMITS` 안에만 둔다(Task 24).
- 여러 문서를 읽는 작업은 `safeParse`로 깨진 문서 한 건만 건너뛰고 문서 id만 로그에 남긴다(Task 9·12·17).
- 여러 사람이 고치는 문서는 `updatedAt` 비교 트랜잭션(`updatePostIfUnchanged`)이나 섹션 단위 병합 저장으로 덮어쓰기를 막는다. 배열은 `arrayUnion`·`arrayRemove`를 쓴다(Task 3·11·12).
- 외부에 부작용을 남기는 작업(게시)은 실행 id를 가진 잠금을 잡고, 쓰기 직전마다 잠금 소유와 대상 상태를 다시 확인한다. 외부에 닿았을 수 있는 상태(컨테이너 id, 미디어 id)는 지우지 않고 표시만 바꾼다(Task 17).
- 앞의 값에서 다음 값을 계산하는 클릭(고른 순서 번호)은 구독 응답을 기다리지 말고 바뀐 값을 Query 캐시에 바로 넣고, 처리기에서는 렌더 때 값이 아니라 캐시의 최신 값을 읽는다. 빠르게 두 번 누르면 둘 다 예전 값으로 계산해 번호가 겹친다(Task 43 E2E에서 발생, `review-photo-grid.tsx`).
- Firestore 바이트 필드는 `instanceof Uint8Array`로 검사하지 않고 `ArrayBuffer.isView`로 본다. jsdom 테스트와 Admin SDK(`Buffer`)의 실행 환경이 달라 `instanceof`가 틀린다(Task 43).
- 생성 재료(`material`)에 새 링크를 넣으면 `runChecks`의 링크 검사가 그 링크를 받는지 함께 확인한다. 재료 속 링크를 통째로 근거로 받지 않는다(기술 소식 요약 속 링크까지 통과한다). 받을 링크만 `allowedUrls`로 넘기고 `checkContext`에 저장해 수정·되돌리기 검사도 같은 값을 쓰게 한다(Task 44: 후기 앨범 링크가 검사에 걸려 매번 다시 쓰기로 돌았고, 재료 링크를 모두 받게 한 첫 수정은 검토에서 되돌렸다).
- 운영진의 추가 지시(`instruction`)는 글쓰기 단계에만 들어간다. 코드가 먼저 정하는 것(사진 카드 배치, 기술 소식 주제 고르기)은 지시로 바꿀 수 없으므로 입력 칸이나 설정으로 받는다. 새 생성 단계를 더할 때 운영진이 지시로 바꾸고 싶어 할 값이 그 단계에서 정해지는지 확인한다(2026-12-02 사용자 보고: 「카드 한 장에 사진 여러 장」 지시가 무시됨, 피클앱 주제를 지시했는데 Gemini 소식이 나옴).
- 프롬프트에 새 데이터 블록 태그를 `fence(tag, …)`로 넣으면 그 태그를 `@/shared/lib/prompting`의 `TAGS`에 더한다. 목록에 없는 태그는 `stripTags`가 지우지 않아 자료 속 `</tag>`가 블록을 닫고 지시처럼 읽힌다(2026-12-02 주제 검색 Task 5, `topic`).
- 웹 검색 결과 URL은 도메인 제한과 관계없이 코드에서 스킴·형식을 검사한다(`new URL`로 파싱해 `https:`·`http:`만). 호스트 검사만으로는 `javascript://blog.google/…`처럼 허용 호스트를 단 주소가 통과한다. 고른 URL이 출처(`sources`)로 저장돼 글 상세 링크와 게시 링크로 나간다(2026-12-02 Task 5 검토, `collect-news.server.ts`).
- 생성 때 정하는 검사 값(이모지 한도 `maxEmoji` 등)도 `checkContext`에 저장하고 스키마 기본값을 둔다. AI 수정이 행사 글의 검사 재료를 새로 만들 때는 저장된 값을 옮겨 담는다. 빠뜨리면 예전 값 없이 다시 계산되거나 기본값으로 바뀐다(2026-11-29 문체 검사).
- 되돌릴 수 없는 정리(사진 지우기)는 그 대상을 더는 가리키지 않는 내용을 저장한 뒤에 한다. 저장한 내용이 쓰는 사진은 남기고 되돌릴 이전 내용(`previousContent`)은 비운다. 생성 전에 지우면 생성이 실패했을 때 예전 글이 지운 사진을 가리킨다(최종 검토, `run-generation.server.ts`).
- 게시 완료 뒤의 정리(사진 지우기)는 게시 결과와 분리한다. 실패해도 `posted`를 바꾸지 않고 글 id·오류 이름만 남기며, 남은 것은 매일 정리 작업이 지운다. 승인·생성 중인 글, 채널에 보내기 시작한 실패 글, 발행 잠금 중인 글이 쓰는 사진은 기간이 지나도 지우지 않는다. 생성만 실패한 글(채널 상태 없음)의 사진은 30일 규칙을 따른다(Task 44 검토 판정).
- 행사를 지울 때 게시했거나 외부에 닿았을 수 있는 글(`posted`, `publish.instagram|threads` 있음)은 지우지 않고 `eventTitle`만 남긴다. 삭제는 한 트랜잭션(쓰기 500건 제한, 행사 하나의 글·회의·할 일은 그보다 적다)이고 읽은 글을 트랜잭션 안에서 다시 읽어 잠금(`lockedUntil`)을 확인한다(Task 22).

### 보안과 경계

- 지켜야 할 불변 조건은 화면만이 아니라 Firestore 보안 규칙에서도 강제하고, 거부되는 경로도 규칙 테스트로 확인한다. 예: 운영진 목록 최소 1명, 자기 자신 삭제 금지(Task 12).
- 클라이언트가 읽으면 안 되는 값(토큰, 웹훅 기록)은 `system/*` 같은 서버 전용 문서에 둔다(Task 17·19).
- 외부에서 오는 요청은 본문을 믿지 않는다. 웹훅은 비밀 경로로 받고, 본문에서는 식별자만 읽어 API로 다시 조회한다(Task 19).
- 로그에는 id·결과·오류 이름만 남긴다. 본문, 이름, 연락처, 토큰, 비밀 경로는 남기지 않는다(Task 5·19).
- 비밀값은 파일이나 표준 입력으로 옮기고 화면·로그·대화에 출력하지 않는다. 테스트는 `.env*`의 값을 쓰지 않는다(Task 13).
- 운영 스크립트에서 `.env`를 셸 `source`/`set -a`로 읽지 않는다. JSON 값(`FIREBASE_SERVICE_ACCOUNT_JSON`)의 따옴표가 벗겨져 파싱이 실패하고, 오류 메시지가 값 전체를 출력한다. `node --env-file=.env`(또는 tsx의 같은 옵션)로 읽는다(2026-11-29 기존 글 조회 중 서비스 계정 키가 세션 출력에 찍힘. 2026-11-30 Threads 토큰 갱신 실패를 진단하다 같은 방식으로 다시 노출돼 키를 교체함: 새 키를 로컬 `.env`·GitHub Secret·Vercel에 넣고 운영을 다시 배포해 확인한 뒤 옛 키를 삭제). 일회성 진단 스크립트도 예외가 아니다.
- 클라이언트에서 `Authorization`을 보내는 훅은 `getIdTokenOrThrow()`(`@/shared/lib/id-token`)로 토큰을 받는다. `currentUser?.getIdToken()`을 그대로 쓰면 로그인이 풀렸을 때 `Bearer undefined`가 나간다(최종 검토).
- 서버만 쓰는 컬렉션(`usageLogs`, `webhookDeliveries`)은 보안 규칙에서 클라이언트 쓰기를 막고, `config`는 `settings` 문서만 쓰게 한다(최종 검토).

### 외부 서비스

- pnpm으로 Firebase 함수를 배포할 때는 함수 패키지의 운영 의존성에 `@google-cloud/functions-framework`를 명시한다. SDK에서 함수를 읽을 수 있어도 Cloud Build는 이 선언이 없으면 실패한다(2026-11-29 Task 35 운영 배포).

- `firestore.rules`·`firestore.indexes.json`을 바꾼 PR은 병합 뒤 `pnpm exec firebase deploy --only firestore:rules,firestore:indexes`로 운영에 올리고, 운영 규칙과 색인 목록을 다시 조회해 확인한다. 에뮬레이터는 복합 색인을 검사하지 않으므로, 새 복합 쿼리는 운영 데이터에 Admin SDK로 한 번 실행해 색인 오류가 없는지 본다(2026-11-29 PR #11 배포 뒤: 사진 규칙 미배포, 글 기간 쿼리의 `createdAt → scheduledAt` 색인 누락).
- 예약 발행은 미래 일시를 포함해 운영 데이터의 대상 판정과 스케줄러의 실제 실행 기록을 따로 확인한다. 주기 설정만으로 게시 완료 시각을 보장하지 않는다(2026-11-29 Task 35).

- 외부 API 응답 형식은 문서만 보고 정했으면 코드 주석에 「미확인」으로 적고, 실제 호출(구조만 출력)로 확인한 뒤 주석을 고친다(Task 16·17·20).
- Claude 모델 가격은 `src/shared/lib/claude/pricing.ts` 한 곳에 출처·확인 날짜와 함께 둔다. 프롬프트 길이 구간 요금(Haiku 5.5의 100K 초과)은 요청마다 정해지므로 비용은 턴마다 계산해 더하고, 사용량 기록은 시도마다 그 시도에서 요청한 모델 id로 남긴다. 서버 측 fallback이 응답한 턴도 요청한 모델로 센다(2026-11-29 Claude 모델 설정 Task 5).
- Claude 요청에는 `thinking: { type: 'adaptive' }`를 명시한다. `claude-opus-5-5`는 생략해도 adaptive로 돌지만, 설정에서 고를 수 있는 Opus 4.6~4.8·Sonnet 4.6은 생략하면 thinking 없이 돈다(2026-11-29 카드 테마·모델 설정 최종 검토).
- 외부 호출에는 제한 시간을 둔다. Vercel 라우트는 응답 마감(웹훅 8초) 안에 끝내고, Claude 생성처럼 긴 작업은 GitHub Actions로 넘긴다(Task 8·19).
- 외부 계정에서 승인·수락·토큰 발급을 하기 전에 로그인된 계정이 GDG 공용 계정(`gdg_busan` 등)인지 확인한다. 개인 계정이면 멈추고 사용자에게 전환을 요청한다(2026-11-28 Meta 연결).
- 운영진에게 토큰 붙여 넣기 같은 기술 작업을 맡기지 않는다. 외부 연결은 개발 담당이 서버 쪽에 한 번 설정하고 이후 갱신은 작업이 자동으로 한다. 화면에는 상태와 경고만 보인다(2026-11-28 사용자 결정, Task 21).
- Meta 새 앱은 Instagram을 통합 로그인 토큰(`graph.facebook.com`, 만료 없음)으로 연결한다(Task 20, 명세 §8.6.1).
- Meta Graph 오류 `code 200`·`subcode 5258005`(「API access blocked.」)는 토큰 문제가 아니라 개발자 계정이 「계정 확인 필요」로 막힌 것이다. 토큰을 다시 넣지 말고 GDG 계정으로 Meta for Developers에 들어가 확인 절차(이메일·reCAPTCHA·문자 코드)를 마친 뒤, API가 풀리면(몇 분 걸림) `refresh-meta-tokens`를 수동 실행한다(2026-11-30 Threads 갱신 실패).
- 외부 콘솔에서 비밀값(client secret, 토큰)을 만든 화면은 스냅숏·스크린숏으로 읽지 않는다. 읽어야 하면 비밀값 형식을 가린 뒤 출력하고, 값은 콘솔의 JSON 내려받기 파일에서 출력 없이 옮긴 다음 파일을 지운다. 이미 출력됐으면 그 비밀값은 폐기하고 새로 발급한다(2026-11-29 Google OAuth 클라이언트 만들기에서 발생, 순환 완료).
- Google OAuth는 Firebase 로그인이 쓰는 동의 화면을 함께 쓴다. 바꾸면 로그인 화면에도 영향이 가므로 Calendar 연결 때문에 손대지 않는다(2026-11-29 확인: 「GDG 부산 편집실」, 외부, 프로덕션).

### 테스트와 검증
- 좁은 화면에서 표(`table`·`tr`·`td`)의 `display`를 바꿔 쌓을 때는 `role="table"`·`row`·`cell`을 명시하고, Biome `noRedundantRoles`는 파일 첫 줄 `biome-ignore-all`에 이유를 적어 예외로 둔다(2026-11-29 회의 목록 390px).

- 먼저 실패하는 테스트는 예전 코드에서 실제로 실패해야 한다. `NaN` 비교처럼 예전 코드에서도 통과하는 테스트는 회귀 방지용으로만 표시한다(Task 20).
- `NEXT_PUBLIC_USE_EMULATORS`는 `1`일 때만 에뮬레이터에 붙는다. Vercel에는 넣지 않는다(Task 13).
- 배포 뒤에는 화면뿐 아니라 서버 경로(API 라우트)도 호출해 확인한다. 브라우저가 Firestore를 바로 읽는 화면만 보면 서버 오류를 놓친다(PR #3: `jwks-rsa` 4가 Vercel에서 로드되지 않아 `pnpm-workspace.yaml` overrides로 3.2.2 고정, Vercel Node 22.x).
- 화면을 바꾼 작업은 로딩·빈 상태·오류·권한 없음 상태까지 실제 브라우저로 열어 캡처하고 확인한다. 화면 틀 밖에 문구가 찍히거나 빈 페이지가 남으면 테스트가 통과해도 완료가 아니다(2026-11-28 사용자 지적: `/` 빈 화면, 왼쪽 위 「확인하는 중입니다」).
- 지연 후에 나타나는 표시(스켈레톤 0.3초)는 CSS `animation`으로 만들지 않는다. 전역 `prefers-reduced-motion` 규칙이 `animation`을 끄므로 영영 숨은 채 남는다. 타이머로 그린다(Task 23).
- jsdom 단위 테스트에서 Radix `Select`는 `scrollIntoView`·포인터 캡처를, `Checkbox`는 `ResizeObserver`를 스텁해야 한다(`meeting-form.test.tsx`, Task 32).
- `useFirestoreQuery`는 첫 요청보다 먼저 온 구독 오류와 데이터 뒤에 온 오류도 오류 상태로 넘긴다. 예전에는 이 오류가 버려져 화면이 「불러오는 중」에 멈췄다(Task 23, 2026-11-29 장애에서 수정).
- 알 수 없는 주소는 `app/(missing)/[...slug]/page.tsx`에서 `notFound()`를 불러 화면 틀 안의 404(상태 코드 404)로 그린다. 본문을 `AuthGate` 안에 두면 로그인 확인 중인 서버 렌더링이 본문을 그리지 않아 `notFound()`가 소비되지 않고 200이 나간다. 그래서 `(missing)`은 머리글만 `AuthGate fallback="header"`로 지키고 본문은 밖에 둔다(Task 23·28).
- 서버가 외부 API를 부르는 흐름의 E2E는 앱 코드에 테스트 분기를 두지 않고, 기준 주소 환경 변수(`GITHUB_API_URL`)를 Playwright `webServer`로 띄운 가짜 서버로 돌린다. 비밀값을 함께 보내는 주소는 에뮬레이터 실행(`NEXT_PUBLIC_USE_EMULATORS=1`)에서만 바꿀 수 있게 한다. 에뮬레이터 데이터를 비우는 E2E는 `firebase-admin`으로 지운 문서를 `afterAll`에서 되돌린다. E2E는 전체 Chromium(`channel: 'chromium'`)으로 돈다. 기본 headless shell은 언어 설정을 무시해 날짜 입력칸을 미국식으로 그린다(Task 25).
- 화면이 서버 경로의 결과만 보여 주고 외부 호출 판단(캐시·실패 대체)은 서버 모듈 단위 테스트가 맡으면, E2E는 그 서버 경로를 `page.route`로 가짜 응답으로 바꾼다(`/api/claude/models`). 외부 API까지 흐름 전체를 보는 E2E는 위의 가짜 서버 방식을 쓴다(2026-11-29 Claude 모델 설정 Task 6).
- 가로로 넘치는 표는 `overflow-x-auto` 영역에 `relative`를 함께 준다. 안의 `sr-only`(absolute)가 스크롤 영역 밖 기준으로 놓여 화면 전체를 넓힌다. 화면 캡처 E2E에서 `document.documentElement.scrollWidth`가 화면 폭 이하인지 확인한다(Task 26).
- 네이티브 `<select>`는 가장 긴 `<option>` 글자만큼 최소 너비를 가져 `grid` 열을 넓히고 대화상자 오른쪽이 잘린다. `<select>`에 `w-full min-w-0`, 폼 `grid`에 `grid-cols-1`을 주고 E2E에서 긴 행사 이름으로 `scrollWidth <= clientWidth`를 확인한다(Task 36, 회의 만들기).
- E2E는 오늘 날짜가 특정 달이라고 가정하지 않는다. 고정 날짜의 시드 데이터를 찾아갈 때는 오늘(서울)과의 차이를 계산해 이동한다. 「다음 달」 한 번으로 2026-12 행사를 찾던 달력 테스트가 2026-12-02부터 CI에서 실패했다(PR #19).
- E2E에서 `type="date"`·`type="time"` 값은 키를 쳐서 넣지 않고 `fill('YYYY-MM-DD')`로 넣는다. 키보드로 닿는지는 `tabTo`로 따로 확인한다. 연·월·일 칸 사이 이동이 Chromium 빌드마다 달라, 로컬에서는 통과한 테스트가 CI에서 `61212-02-02`를 넣었다(PR #14).
- E2E에서 Radix `Select`를 키보드로 고를 때는 `Enter`로 연 뒤 지금 값의 `option`에 포커스가 간 것을 기다리고 화살표 키를 누른다. 기다리지 않으면 목록이 그려지기 전의 키가 버려져 값이 바뀌지 않는다(2026-12-02 사진 카드 묶음 Task 4 E2E).
- 보이는 글자와 이름이 어긋나지 않게 버튼은 `aria-label` 대신 `sr-only`를 쓴다는 규칙의 유일한 예외는 Radix `Select` 트리거(`combobox`)다. `combobox`는 안의 글자로 이름을 얻지 못하므로 `aria-label`을 주되, 보이는 선택값을 반드시 포함한다(「열 제목 종류 점수」). 펼치기 같은 일반 버튼은 계속 `sr-only`로 붙인다(Task 40, 설문 분류 표).
- 막힌 단추를 `aria-disabled`로 두는 곳은 따로 스타일을 주지 않는다. 공용 `Button`이 `aria-disabled:` 스타일을 가지고 있어 `disabled`와 똑같이 보인다(Task 27).
- 키보드로 넘기는 대화상자(큰 보기의 「이전」·「다음」·「고르기」)에서는 막힌 단추를 `disabled`로 두지 않는다. 포커스가 있던 단추가 `disabled`가 되면 포커스가 `body`로 빠져 대화상자의 ←·→ 키 처리가 멈추고, Radix 포커스 가두기도 되돌리지 않는다(2026-11-29 사진 크게 보기 검토).
- 링크가 없어야 함을 확인할 때 `queryByRole('link')`만 쓰지 않는다. React 19는 `href=""`를 지워 빈 링크가 role 조회에 잡히지 않으므로 글자(`queryByText`)로도 센다(2026-11-29 회의 캘린더 최종 검토, `event-detail.test.tsx`).
- 범례와 칠하는 쪽이 같은 색을 써야 하면 상수 하나를 함께 읽고, 범례 스워치와 칠한 요소의 색이 같은지 테스트로 비교한다(Task 27, 달력 범례 불일치).
- 스타일 금지 규칙은 임의 값(`rounded-[50%]`)으로 피하지 않는다. 필요하면 예외를 `src/shared/ui`의 이름 있는 컴포넌트(`Dot`)로 만들고 `no-generic-styles.test.ts`에 이유와 함께 적는다(Task 27 검토).
- 설정은 하위 화면(`?section=team|quality|automation|connections`)과 왼쪽 「설정 메뉴」로 나누고, 하위 화면의 폼은 저장 바 구성원(`useSaveMember`)으로 등록해 섹션마다 자기 값만 검사해 저장한다. 저장은 구독으로 받은 최신 문서 위에 그 섹션 값만 얹는다. 저장 바의 떠나기 확인은 경로나 검색어(`?section=`)가 다른 링크에서 뜬다(Task 28, 2026-11-29 차분한 작업 도구 Task 6).
- 서버 컴포넌트(`app/**/page.tsx`)가 읽는 상수는 `'use client'` 모듈에서 내보내지 않는다. 서버에서는 클라이언트 참조로 바뀌어 배열 메서드가 실패하고 화면이 「화면을 불러오지 못했습니다」가 된다(단위 테스트는 통과). `model/` 같은 일반 모듈에 둔다(2026-11-29 차분한 작업 도구 Task 6, `SETTINGS_SECTIONS` E2E에서 발생).
- 행사 상세는 탭(`?tab=overview|posts|meetings|ops|review`)으로 나누고 `TabsContent`를 `forceMount`+`data-[state=inactive]:hidden`으로 둔다. 비활성 탭을 언마운트하면 쓰던 입력과 저장 바 구성원이 사라진다. 숨은 탭 안의 요소는 E2E에서 누를 수 없으므로 탭을 먼저 누르거나 `?tab=`으로 연다(2026-11-29 차분한 작업 도구 Task 4).
- 저장 바 구성원은 `validate`·`focusInvalid`를 함께 넘긴다. 「저장」은 바뀐 구성원을 모두 먼저 검사하고 하나라도 실패하면 아무것도 저장하지 않으며 「입력한 값을 확인해 주세요.」를 보인다. 숨은 탭·구역의 필드는 `display:none`이라 포커스가 옮겨지지 않으므로 `SaveGroup`의 `onInvalid`에서 `flushSync`로 그 탭을 먼저 그린 뒤 `focusInvalid`로 첫 오류 필드에 포커스한다. 포커스할 필드는 렌더 전이라 오류 상태 대신 같은 검사기로 다시 찾는다(2026-11-29 차분한 작업 도구 최종 검토).
- 글 상세는 넓은 화면(`lg`)에서 탭 목록을 숨기고 모든 `TabsContent`를 두 열로 보인다(`lg:data-[state=inactive]:grid`). 숨은 탭(`display: none`) 안의 고정 요소는 보이지 않는다. 그래서 다른 탭에는 페이지가 그리는 고정 바(「승인하기」)를 따로 두고, 누르면 `flushSync`로 탭을 먼저 바꾼 뒤 포커스를 옮긴다. 고정 바처럼 내용을 덮는 요소에는 `html`의 `scroll-padding`(`calc(바 높이 + env(safe-area-inset-bottom))`)과 탭 내용 아래 여백을 함께 준다(2026-11-29 차분한 작업 도구 Task 5).
- 흐름 E2E가 데이터를 더할 때는 전용 id의 행사·문서를 만들고 `afterAll`에서 지운다. 시드 행사에 더하면 `screens.spec.ts` 캡처와 다른 흐름이 달라진다. `pnpm test:e2e`는 인자를 받지 않으므로 한 파일만 돌리려면 `firebase emulators:exec --only auth,firestore --project demo-newsroom "pnpm exec tsx scripts/seed-emulator.ts && pnpm exec playwright test <파일>"`을 쓴다. `emulators:exec` 안에서는 `playwright`가 PATH에 없으므로 `pnpm exec`를 붙인다(Task 45, 인자를 넘기면 `Too many arguments`로 실패. 2026-11-29 차분한 작업 도구 Task 9).
- 화면 점검 E2E(`tests/e2e/screens.spec.ts`)는 화면을 고칠 때마다 다시 돌리고 `test-results/screens/*.png`를 직접 열어 본다. 전체 캡처 전에 「불러오는 중」 표시가 사라지고 이미지가 다 받아질 때까지 기다린다. 기다리지 않으면 카드 미리보기가 빈 칸으로 찍힌다(Task 28).
- 보이는 글자와 다른 `aria-label`을 주지 않는다. axe `label-content-name-mismatch`(WCAG 2.5.3)가 실패한다. 이름에 더할 말(날짜 등)은 `sr-only`로 보이는 글자 앞에 붙인다(Task 33, 달력 「12월 3일 회의 만들기」).
- 빈 `role="alert"` 영역을 `grid gap-*`의 칸으로 두면 빈 줄 간격이 생긴다. 제목과 같은 칸으로 묶는다(Task 28).
- E2E 가짜 서버 포트를 새로 정할 때는 `lsof -ti tcp:<포트> -sTCP:LISTEN`으로 비어 있는지 먼저 본다. `reuseExistingServer: false`라 다른 프로그램(SSH 포트 포워딩 등)이 잡고 있으면 E2E 전체가 시작되지 않는다. 포트 상수는 `tests/e2e/env-keys.ts`에 둔다(2026-11-29 앨범 사진 Task 3: 3102가 SSH 터널에 잡혀 3104로 옮김).
- 같은 저장소에서 다른 세션의 개발 서버(:8000)가 돌 수 있다. 끄거나 `.next`를 지우지 않는다. E2E는 `.next/e2e`에 빌드한다(Task 13).
- 커밋은 경로를 지정해 만든다. `git commit -a`는 사용자 작업 파일(`.gitignore`·`mise.toml`)을 함께 넣는다(2026-11-29 C 설계 커밋에서 발생, 푸시 전 되돌림).
- OAuth 앱은 「프로덕션」으로 둔다. 「테스트」 상태의 refresh token은 7일 뒤 만료된다(Google OAuth 문서, Task 29).

## 검증

- 커밋 전: `pnpm test`, `pnpm typecheck`, `pnpm lint`.
- 규칙·동시 편집 테스트: `pnpm test:rules`. Firebase 에뮬레이터가 Java 21 이상을 요구한다(Homebrew `openjdk@21`).
- 빌드: `NEXT_PUBLIC_FIREBASE_*`를 비운 상태로 `pnpm build`가 경고 없이 통과해야 한다. CI도 이 값 없이 빌드한다. 로컬에서는 `unset`으로는 비워지지 않는다(Next가 `.env`에서 다시 채운다). `NEXT_PUBLIC_FIREBASE_API_KEY= …`처럼 빈 값으로 넘긴다(2026-11-29 차분한 작업 도구 Task 9). 글꼴 경고가 남으면 `.next`를 지우고 다시 빌드해 확인한다.
- E2E·접근성: `pnpm test:e2e`. Java 21이 필요하고 포트 8080·9099(에뮬레이터)·3100(앱)을 쓴다. 테스트용 앱은 `.next/e2e`에 따로 빌드하고 `.env*`의 값은 쓰지 않는다. 에뮬레이터를 이미 띄워 두었으면 끄고 돌린다.
- 화면을 바꾼 Task는 `pnpm test:e2e`의 흐름·접근성 검사를 넓히거나, 에뮬레이터와 가상 데이터로 화면을 열어 확인한다.
- PR을 합치기 전에 CI 결과와 PR의 모든 댓글(봇 점검 포함)을 읽고 사용자에게 보고한다.

## 외부 서비스

Firebase 프로젝트, Vercel, Meta 개발자 앱, 티켓타코 API 키는 GDG 공용 계정으로 만든다. 만들기 전에 무엇을 어떤 이름으로 만들지 사용자에게 보여 주고 확인받는다.
