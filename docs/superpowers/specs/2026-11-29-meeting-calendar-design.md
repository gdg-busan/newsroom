# 운영진 회의 Google Calendar 초대 설계

상태: 승인 (2026-11-29)

## 목적

운영진 회의를 편집실에서 만들면 GDG 계정(`contact.gdgbusan@gmail.com`) 캘린더에 일정이 생기고, Meet 링크가 붙고, 참석자에게 초대가 간다. 지금은 편집실 회의와 캘린더 초대를 따로 만들어야 한다. 회의록은 편집실에 두고 일정에는 회의 화면 링크만 넣는다(2026-11-29 사용자 결정).

진입점은 「달력」과 행사 상세 두 곳이다(사용자 요청). 기존 진입점(「회의」 목록, 「오늘」, 「행사」 목록의 「새 회의」)도 같은 화면을 쓴다.

## 목표

1. 「새 회의」에서 회의를 만들면 캘린더 일정이 함께 만들어진다. 일정에는 Meet 링크, 고른 참석자 초대, 편집실 회의 화면 링크가 들어간다.
2. 「달력」에서 화면을 떠나지 않고 날짜를 골라 회의를 만들 수 있고, 행사 상세에서는 그 행사를 미리 고른 채로 만든다.
3. 회의 화면에서 「Meet 참여」와 「캘린더에서 보기」로 바로 이동한다.
4. Google 연결은 개발 담당이 한 번 하고, 운영진은 아무것도 하지 않는다. 설정에는 연결 상태만 보인다(Meta와 같은 방식).
5. 캘린더 일정 만들기가 실패해도 회의는 남고, 회의 화면에서 다시 보낼 수 있다.
6. 회의 화면에서 회의를 삭제할 수 있다. 캘린더 일정이 있으면 함께 취소하고 참석자에게 취소 메일이 간다(2026-11-29 사용자 요청). 행사 삭제는 이미 있다(PR #5).

## 하지 않는 것

1. 회의 일시·참석자 수정과 그에 따른 캘린더 동기화. 바뀌면 GDG 계정 캘린더에서 직접 고친다.
2. 참석 응답(수락·거절) 표시.
3. Google 문서 회의록, Drive 첨부.
4. 반복 회의.
5. 운영진 개인 계정으로 일정 만들기. 주최자는 항상 GDG 계정이다.

## 제약

1. GDG 계정은 일반 Gmail이다. 서비스 계정은 일반 Gmail 캘린더에서 참석자를 초대하거나 Meet을 만들 수 없으므로 OAuth로 받은 GDG 계정 refresh token을 쓴다.
2. OAuth 앱이 「테스트」 상태면 refresh token이 7일 뒤 만료된다. 앱을 「프로덕션」으로 둔다. 확인되지 않은 앱 경고는 승인할 때 한 번 넘긴다(사용자 100명 한도 안).
3. 권한은 `https://www.googleapis.com/auth/calendar.events`와 계정 확인용 `openid email`만 요청한다.
4. 토큰은 Firestore `system/google`(Admin SDK 전용, 기존 규칙)에 두고 어떤 응답·로그에도 담지 않는다. client id·secret은 환경 변수 `GOOGLE_OAUTH_CLIENT_ID`·`GOOGLE_OAUTH_CLIENT_SECRET`(Vercel)로 둔다.
5. 공개 저장소다. 테스트와 문서에는 가짜 값만 쓴다.
6. 외부 승인 전 로그인 계정이 GDG 계정인지 확인한다.

## 접근 방식

| 방식 | 내용 | 판단 |
| --- | --- | --- |
| 1. 서버 저장 refresh token | 개발 담당이 연결 스크립트로 한 번 승인, 서버가 Calendar API 호출 | 선택(2026-11-29 사용자 결정). Meta 연결과 같은 구조라 코드·테스트·문서가 저장소 안에 있고 Claude Code와 Codex가 같이 다룬다 |
| 2. GDG 계정 소유 Apps Script | 서버가 비밀 키로 Apps Script 웹 앱 호출 | OAuth 앱이 필요 없지만 코드가 저장소 밖에 있고 테스트·변경 추적이 어렵다 |
| 3. 서비스 계정 + 캘린더 공유 | 공유 캘린더에 서비스 계정이 일정 작성 | 일반 Gmail에서 초대·Meet이 안 돼 목표를 못 이룬다 |

## 설계

### Google 연결

- `scripts/connect-google.ts`: 로컬 loopback OAuth(`access_type=offline`, `prompt=consent`)로 승인 코드를 받아 refresh token을 얻는다. id token의 email이 `--expect-email`(기본 `contact.gdgbusan@gmail.com`)과 다르면 저장하지 않고 중단한다. 쓰기 전 대상 Firebase 프로젝트를 출력하고, `FIRESTORE_EMULATOR_HOST`가 있으면 `--emulator` 없이는 중단한다(`connect-meta.ts`와 같은 규칙).
- `system/google` 문서: `{ refreshToken, accountEmail, connectedAt, status: 'ok' | 'reauth' }`.
- Calendar 호출에서 `invalid_grant`가 오면 `status`를 `reauth`로 바꾼다.
- 상태 조회 `GET /api/google/connection`(운영진만): `{ connected, accountEmail, needsReauth }`. 토큰은 담지 않는다.
- 설정 화면의 외부 연결 구역에 「Google Calendar」 줄을 더한다: 「contact.gdgbusan@gmail.com 연결됨」 / 「다시 연결이 필요합니다」 / 「연결되지 않음」, 그리고 개발 담당이 할 일을 README 링크로 안내한다.

### 회의 만들기

- 회의 만들기를 서버 경로 `POST /api/meetings`로 옮긴다(`verifyOperator`). 입력: `eventId | null`, `title`, `heldAt`(ISO), `durationMinutes`, `attendees`(이메일 목록, 운영진 명단 안의 값만 허용), `sendInvite`(boolean).
- 순서: Firestore에 회의를 먼저 만들고, `sendInvite`면 캘린더 일정을 만든 뒤 결과를 회의 문서 `calendar` 필드에 쓴다. 응답은 `{ id, calendar }`.
- 캘린더 일정:
  - `events.insert`(`calendarId: 'primary'`, `conferenceDataVersion: 1`, `sendUpdates: 'all'`).
  - 일정 id는 회의 id에서 만든 고정값(base32hex)으로 한다. 같은 회의로 다시 보내면 409가 나고 기존 일정을 읽어 그대로 쓴다. 중복 일정이 생기지 않는다.
  - `conferenceData.createRequest.requestId`는 회의 id, 종류 `hangoutsMeet`.
  - 제목: 회의 제목. 행사가 있으면 「[행사 제목] 회의 제목」.
  - 설명: 「회의록: {APP_BASE_URL}/meetings/{id}」.
  - 시작·끝: `heldAt`부터 `durationMinutes`, 시간대 `Asia/Seoul`.
  - 참석자: 고른 운영진 이메일.
- 회의 문서 `calendar` 필드(선택): `{ status: 'created', eventId, htmlLink, meetUrl } | { status: 'failed', reason: 'notConnected' | 'reauth' | 'error' }`. 없으면 초대를 보내지 않은 회의다. 기존 회의는 필드가 없다.
- 다시 보내기 `POST /api/meetings/{id}/calendar`: `status`가 `created`면 아무것도 하지 않고 그대로 돌려준다. 회의에 저장된 길이를 쓴다.
- 회의 문서에 `durationMinutes`를 더한다(기존 회의는 없음 → 화면은 60분으로 본다).

### 화면

- 「새 회의」:
  - 「길이」 선택(30·60·90·120분, 기본 60).
  - 「Google Calendar로 초대 보내기」 체크(기본 켜짐). Google이 연결되지 않았거나 다시 연결이 필요하면 꺼진 채 비활성이고 이유를 한 줄로 보인다.
  - 주소 값 `?date=YYYY-MM-DD`가 있으면 일시의 날짜를 미리 채운다(시각은 비움). `?eventId=`는 지금처럼 행사를 미리 고른다.
  - 회의는 만들어졌는데 초대가 실패하면 회의 화면으로 이동하고 거기서 실패를 보인다.
- 회의 화면 머리:
  - `created`: 「Meet 참여」(meetUrl, 새 탭), 「캘린더에서 보기」(htmlLink, 새 탭).
  - `failed`: 「캘린더 초대를 보내지 못했습니다」와 이유, 「다시 보내기」.
  - 필드 없음: 「캘린더 초대 보내기」(나중에 보내기).
- 「달력」: 화면을 떠나지 않고 바로 회의를 만든다(2026-11-29 사용자 요청).
  - 머리에 「새 회의」 버튼, 월간 표의 날짜 칸과 좁은 화면 날짜별 목록의 날짜 머리에 「이 날 회의 만들기」 버튼(칸에 마우스를 올리거나 포커스하면 보인다).
  - 누르면 `shared/ui/dialog`로 「새 회의」와 같은 입력 양식을 띄운다. 「이 날 회의 만들기」는 날짜를 미리 채운다.
  - 만들면 대화상자를 닫고 달력에 회의가 바로 나타난다. 「회의 열기」 링크가 있는 알림을 보인다. 초대가 실패했으면 알림에 그 사실을 함께 쓴다.
  - 입력 양식은 「새 회의」 화면과 달력 대화상자가 같은 컴포넌트를 쓴다.
  - `/meetings/new?date=YYYY-MM-DD`도 같은 날짜 채우기를 지원한다(다른 진입점과 직접 주소용).
- 행사 상세: 기존 「새 회의」(`?eventId=`)를 유지한다. 회의 목록 줄에 Meet 링크가 있으면 「Meet」 링크를 더한다.

### 회의 삭제

- 회의 화면 아래에 「회의 삭제」(`ConfirmAction`, 확인 문구 「정말 삭제」 — 행사 삭제와 같은 2단계). 삭제하면 「회의」 목록으로 이동한다.
- 서버 경로 `DELETE /api/meetings/{id}`(운영진만). 순서:
  1. `calendar.status`가 `created`면 `events.delete`(`sendUpdates: 'all'`)로 일정을 취소한다. Google이 404·410이면 이미 없는 것으로 본다.
  2. 회의 문서와 `blocks` 하위 문서를 지운다.
- 일정 취소가 실패하면(연결 없음·끊김·오류) 회의를 지우지 않고 이유를 보인다. 초대받은 사람에게 지워진 회의록 링크만 남는 일을 막는다. (설계자 판단)
- 회의에서 만든 할 일(`tasks`)은 행사의 후속 작업이라 지우지 않는다. (설계자 판단)
- 행사를 삭제하면 지금처럼 회의는 일반 회의로 남고, 캘린더 일정도 그대로 둔다.

### 문서

- README 외부 서비스·운영 메모에 Google Cloud OAuth 클라이언트(데스크톱 앱 형식) 만들기, 앱 「프로덕션」 전환, `connect-google.ts` 실행, 「다시 연결이 필요합니다」일 때 다시 실행하는 절차.
- `docs/agents/development.md` 「구현하며 정한 규칙」에 연결 과정에서 확인한 사실을 근거와 함께 더한다.

## 설계 중 정한 것

검토자 질문에 답으로 정했다. (설계자 판단)는 사용자 확인 전 판단이다.

1. 준비 작업: Firebase 프로젝트 `newsroom-72406`의 Google Cloud 프로젝트에 OAuth 동의 화면과 「데스크톱 앱」 클라이언트를 만든다. GDG 계정으로 로그인했는지 확인한 뒤 진행한다. `calendar.events`는 민감 범위지만 확인되지 않은 앱도 사용자 100명 한도 안에서 쓸 수 있으므로 앱 확인 심사는 받지 않는다. 계획의 첫 Task 앞에 수동 준비 단계로 둔다. (설계자 판단)
2. `heldAt`은 지금처럼 `seoulDateTimeToIso`가 만든 `+09:00` 붙은 ISO 문자열이다. 서버는 오프셋을 그대로 쓰고 끝 시각만 더한다.
3. 참석자는 `config/settings.allowlist`(운영진 명단) 안의 이메일만 받는다. 서버가 명단 밖 값이 있으면 400으로 거절한다.
4. 0명 초대도 허용한다. 일정과 Meet 링크만 생긴다. (설계자 판단)
5. 중복 제출: 화면은 제출 중 버튼을 막는다. 일정 id가 회의 id에서 정해지므로 다시 보내기로 중복 일정이 생기지 않는다. 일정은 만들어졌는데 `calendar` 필드 쓰기가 실패하면, 회의 화면에는 「캘린더 초대 보내기」가 보이고 누르면 409 경로로 기존 일정을 이어 붙인다. API 직접 반복 호출로 회의가 여러 개 생기는 경우는 B의 행사 없는 글과 같은 수준으로 두고 막지 않는다. (설계자 판단)
6. 보안 규칙은 바꾸지 않는다. 블록 편집·회의록 정리가 클라이언트 쓰기를 쓴다. 화면의 회의 만들기만 서버 경로로 옮기고 `createMeeting` 클라이언트 함수는 지운다. `calendar` 필드는 서버만 쓰지만 규칙으로 막지는 않는다(운영진만 쓸 수 있는 문서라 위험이 작다). (설계자 판단)
7. 일정 제목의 행사 제목은 보낼 때마다 행사 문서를 새로 읽는다. (설계자 판단)
8. `durationMinutes`와 `calendar`는 회의 스키마에서 선택 값이다. `?date=` 값이 날짜 형식이 아니면 무시한다.

## 빌더에게 맡기는 것

- OAuth·Calendar 호출은 `fetch`로 직접 하거나 이미 설치된 라이브러리를 쓴다. 새 의존성은 꼭 필요할 때만 더한다.
- access token 캐시 여부(요청마다 refresh해도 된다).
- 오류 문구의 세부 표현(화면 문구 규칙을 따른다).
- 테스트는 Calendar API를 가짜로 바꿔 끼운다. 실제 Google 호출은 연결 후 수동 확인 한 번으로 한다.
