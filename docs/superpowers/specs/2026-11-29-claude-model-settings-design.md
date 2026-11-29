# Claude 모델 설정 설계

상태: 승인(2026-11-29 사용자 승인)
기준: `main@d8f02e0`(2026-11-29). 상위 명세: [편집실 설계 명세](2026-11-28-newsroom-design.md) §11(Claude 호출), 「구현 기준 · Claude 호출」.

## 1. 왜 하는가

Claude 모델이 `src/shared/lib/claude/client.server.ts`에 `claude-opus-5-5`로 고정돼 있다. 월 한도 계산 가격(`usage.ts`의 `PRICE`)도 그 모델 하나 기준이다. 운영진은 설정에서 모델을 고르고, 새 모델이 나오면 목록에 자동으로 나타나기를 원했다(2026-11-29 사용자 요청).

## 2. 사용자 결정

- 2026-11-29 사용자 결정: 기본 모델 하나를 고르고, 작업 종류마다 다른 모델로 바꿀 수 있다.
- 2026-11-29 사용자 결정: 가격을 모르는 새 모델도 고를 수 있게 보인다. 월 한도는 아는 모델 중 가장 비싼 가격으로 계산한다.

## 3. 목표

1. 설정 「자동화」 하위 화면에 「Claude 모델」 패널이 있다. 「기본 모델」 하나와 작업 종류 5개(회의 정리, 행사 글, 소식 글, 글 수정, 설문 요약)의 모델을 고른다. 작업 종류의 기본 선택은 「기본 모델 따름」이다.
2. 선택지는 Anthropic Models API(`GET /v1/models`)에서 받은 목록이다. 하루 한 번 서버가 새로 받아 둔다. 새 모델은 다음 갱신 때 나타난다.
3. 이 앱에 필요한 기능이 없는 모델은 보이지 않는다. 기준은 모델 정보의 `capabilities`다: 구조화 출력, `effort`, adaptive thinking. 행사 글은 이미지 입력도 필요하다(후기 사진 글). 요청에는 모델과 관계없이 `thinking: { type: 'adaptive' }`를 보낸다. 생략하면 Opus 4.6~4.8·Sonnet 4.6은 thinking 없이 돈다(2026-11-29 최종 검토).
4. 가격표에 없는 모델에는 「가격 미확인」을 붙이고, 사용량과 월 한도는 가격표의 최고가로 계산한다.
5. 사용량 기록에 모델 id를 남긴다. 설정의 사용량 표는 지금처럼 작업 종류별 금액을 보이고, 모델별 금액은 보이지 않는다(설계자 판단: 표를 늘리지 않는다).
6. 고른 모델이 목록에서 사라지거나 호출이 「모델 없음」(404)으로 실패하면 기본 모델(없으면 `claude-opus-5-5`)로 한 번 다시 부르고, 오류 이름과 모델 id만 로그에 남긴다.

## 4. 하지 않는 것

1. 모델별 `effort` 설정. 작업 종류마다 지금 정한 값(`medium`·`high`)을 쓰고, 모델이 그 값을 지원하지 않으면 지원하는 가장 가까운 값으로 바꾼다.
2. 가격 자동 수집. 가격은 공식 가격 페이지에서 확인해 코드의 가격표에 더한다.
3. Bedrock·Vertex 같은 다른 플랫폼.

## 5. 설계

### 5.1 저장

- `config/settings`에 `claudeModels: { default: string | null; byKind: Partial<Record<UsageKind, string>> }`를 더한다. 없으면 `default`는 `claude-opus-5-5`로 읽는다(저장 스키마 기본값).
- 받아 둔 모델 목록은 서버 전용 문서 `system/claudeModels`에 `{ fetchedAt, models: { id, displayName, createdAt, maxInputTokens, maxTokens, eligible: Record<UsageKind, boolean> }[] }`로 둔다(「클라이언트가 읽으면 안 되는 값은 `system/*`」 규칙과 같은 자리지만, 비밀은 아니다). 화면은 서버 경로 `GET /api/claude/models`로 읽는다.

### 5.2 목록 갱신

- 서버 경로가 목록을 줄 때 `fetchedAt`이 24시간보다 오래됐으면 Models API를 다시 부른다(`client.models.list()`, 자동 페이지 넘김). 실패하면 받아 둔 목록을 그대로 쓰고 오류 이름만 남긴다.
- 별도 예약 작업은 두지 않는다(설계자 판단: 설정 화면을 열 때 갱신하면 충분하다).

### 5.3 가격표

- `src/shared/lib/claude/pricing.ts` 한 곳에 모델 id별 입력·출력 $/MTok를 둔다. 값의 출처는 공식 가격 페이지이고 확인 날짜를 적는다. 2026-11-29 기준 값(Claude API 문서): Fable 5.2 $8/$40, Fable 5.1·5 $10/$50, Opus 5.5 $4/$20, Opus 5·4.8·4.7·4.6 $5/$25, Sonnet 5.5·5 $2/$10, Sonnet 4.6 $3/$15, Haiku 5.5 $0.10/$0.50(프롬프트 100K 토큰 초과 시 $0.50/$2.50), Haiku 4.5 $1/$5.
- 가격표에 없는 모델은 가격표의 최고가(지금은 $10/$50)로 계산한다.
- 웹 검색 요금($10/1,000회)은 지금처럼 따로 더한다.

### 5.4 호출

- `createClaudeCaller`가 작업 종류로 모델을 고른다: `byKind[kind] ?? default`.
- 거부 시 다른 모델로 넘기기(`fallbacks: 'default'`, beta `server-side-fallback-2026-07-01`)는 지원이 확인된 모델(Fable 5.2·5.1, Opus 5.5·5, Sonnet 5.5)에만 보낸다. 모르는 모델에 보내면 400이 날 수 있다.
- `effort`는 모델의 `capabilities.effort`에서 지원하는 값만 보낸다.
- 소식 글의 웹 검색 도구(`web_search_20260209`)를 그 모델이 지원하는지 Models API로 알 수 없다. 소식 글에 고른 모델이 도구 오류(400)로 실패하면 기본 모델로 다시 부른다(설계자 판단).

## 6. 제약

1. Claude 호출은 지금처럼 `@/shared/lib/claude`의 호출기로만 한다.
2. Models API는 생성과 같은 API 키를 서버에서만 쓴다.
3. 설정 화면의 저장은 「자동화」 하위 화면의 저장 바를 따른다.
4. 테스트는 Models API 응답을 가짜로 주입한다. 실제 API를 부르지 않는다.

## 7. 미결 사항

1. 모델별 응답 품질 차이(특히 Haiku로 글 쓰기)는 확인하지 않았다. 바꾼 뒤 글 품질은 운영진이 검사 결과와 미리보기로 판단한다.
2. 모델이 지원 종료(retire)되면 목록에서 사라지고 3-6의 다시 부르기가 동작한다. 설정 화면에 「선택한 모델을 더 쓸 수 없습니다」 안내를 보인다.
3. 2026-11-29 Models API 실제 호출 확인: 모델 14개를 받았고 `capabilities` 경로(`structured_outputs`, `image_input`, `thinking.types.adaptive`, `effort`와 `effort.{low,medium,high,xhigh,max}`의 `supported`)가 구현과 같다. 자격이 있는 모델은 12개다. `claude-opus-4-5`와 `claude-haiku-4-5`는 adaptive thinking이 없어 빠진다.
