# Google Photos Picker API 조사 (2026-11-29)

1차 자료(developers.google.com, support.google.com, firebase.google.com)만 사용했다. 확인하지 못한 항목은 「미확인」으로 표시한다. 코드는 바꾸지 않았다.

## 결론

1. 공유 앨범 읽기는 Library API에서 제거됐다(2025-03-31). 공유 앨범 선택은 Picker API로만 가능하다.
2. Picker는 앨범을 직접 지정하지 못한다. 선택 UI는 사용자의 최신 사진을 보여 주고, 사용자가 앨범 제목으로 검색해 고른다. 「미확인」: 가입한 공유 앨범 항목이 선택 UI에 나오는지에 대한 공식 문서 문구.
3. 앱은 `pickerUri`를 새 창이나 탭으로 열고(iframe 불가) 폴링하다가 `mediaItems.list`로 `baseUrl`을 받는다. `baseUrl` 요청에는 `Authorization: Bearer` 헤더가 필요하다.
4. 바이트 다운로드는 서버 프록시가 안전하다. 「미확인」: `baseUrl`의 CORS 허용 여부. 문서에 CORS 언급이 없다.
5. 스코프는 `photospicker.mediaitems.readonly` 하나다. 「미확인」: sensitive/restricted 분류. 문서가 분류를 명시하지 않는다. Cloud Console에서 스코프를 추가할 때 표시되는 분류로 확인해야 한다.
6. 브라우저에서 짧은 access token만 받으려면 Google Identity Services `initTokenClient`가 문서상 refresh token 없는 방식이다. Firebase `addScope`도 access token을 주지만 Firebase 문서가 이 용도를 안내하지는 않는다.
7. 저장 정책: 사용자가 고른 사진을 우리 DB에 보관하는 것은 문서상 금지 문구가 없다. 「미확인」: 보관 기간 상한. 60분 캐시 제한은 Library API 기준 문서에만 있다.

## 1. Picker 웹 흐름

- 서비스 엔드포인트는 `https://photospicker.googleapis.com`이다. https://developers.google.com/photos/picker/reference/rest
- 전체 순서: OAuth 토큰 확인, 세션 생성, `pickerUri` 전달, `mediaItemsSet` 폴링, 목록 조회, `baseUrl`로 바이트 조회. https://developers.google.com/photos/picker/guides/get-started-picker
- `sessions.create`: `POST https://photospicker.googleapis.com/v1/sessions`. 요청 본문은 `PickingSession`(선택 필드 `pickingConfig`), 응답은 새 `PickingSession`이다. 스코프는 `photospicker.mediaitems.readonly`. https://developers.google.com/photos/picker/reference/rest/v1/sessions/create
- `PickingSession` 필드. https://developers.google.com/photos/picker/reference/rest/v1/sessions
  - `id`: Google이 생성한 세션 ID(출력 전용)
  - `pickerUri`: 사용자를 Google Photos 선택 화면으로 보내는 URI. 사용자가 해당 Google 계정으로 로그인돼 있어야 하고 iframe에서 열 수 없다. `/autoclose`를 붙이면 선택 후 창이 닫힌다.
  - `pollingConfig`: `pollInterval`(다음 폴링까지 권장 대기), `timeoutIn`(타임아웃까지 총 시간). `mediaItemsSet`이 false일 때만 채워진다.
  - `expireTime`: 세션과 선택 항목의 접근 만료 시각(RFC 3339)
  - `mediaItemsSet`: 선택이 끝나 `mediaItems.list`로 조회할 수 있으면 true
- `pickerUri` 열기. https://developers.google.com/photos/picker/guides/sessions
  - iframe 불가: "cannot be opened in an iframe due to security reasons".
  - 웹은 `/autoclose`를 붙인다(위 두 문서).
  - 새 탭·팝업 사용 여부: 「미확인」. 문서가 다루지 않는다. 새 창·탭이 사실상 유일한 선택지이지만 이는 추론이다.
- `sessions.get`: `GET /v1/sessions/{sessionId}`. 세션이 없거나 내 것이 아니면 `NOT_FOUND`, 만료되면 `PERMISSION_DENIED`. https://developers.google.com/photos/picker/reference/rest/v1/sessions/get
- `mediaItems.list`: `GET https://photospicker.googleapis.com/v1/mediaItems?sessionId=...`. `pageSize` 기본 50·최대 100, `pageToken`, 응답은 `mediaItems[]`와 `nextPageToken`. https://developers.google.com/photos/picker/reference/rest/v1/mediaItems/list
- 항목 필드. https://developers.google.com/photos/picker/reference/rest/v1/mediaItems
  - `type`: `PHOTO` 또는 `VIDEO`
  - `mediaFile.baseUrl`, `mediaFile.mimeType`, `mediaFile.filename`
  - `mediaFile.mediaFileMetadata.width`, `.height`: 원본 픽셀 크기
- `sessions.delete`: `DELETE /v1/sessions/{sessionId}`, 성공 시 빈 JSON. 사용자가 고르고 앱이 바이트를 받은 뒤 삭제하는 것을 권장한다. https://developers.google.com/photos/picker/reference/rest/v1/sessions/delete , https://developers.google.com/photos/picker/guides/sessions

## 2. 다운로드

출처는 https://developers.google.com/photos/picker/guides/media-items 이다.

- `baseUrl` 뒤에 크기 파라미터를 붙여야 한다. 예: `=w2048-h1024`(최대 너비·높이). 다운로드 또는 두 차원이 없으면 URL이 동작하지 않는다.
- `-c`를 붙이면 정확한 w·h로 자르고(1에서 16383), 비율을 유지한 채 축소 후 자른다.
- `=d`는 위치 정보를 제외한 Exif를 유지한 원본을 받는다. 비디오는 `=dv`.
- `mediaFile`의 `baseUrl` 요청에는 "valid OAuth 2.0 bearer token"을 담은 `Authorization` 헤더가 필요하다.
- `baseUrl`은 60분간 유효하다. 사용자가 앱 권한을 철회하면 더 일찍 만료될 수 있다.
- CORS: 「미확인」. 위 문서와 REST 레퍼런스 어디에도 CORS 언급이 없다. Authorization 헤더가 필요하므로 브라우저 직접 fetch는 사전 요청(preflight) 대상이 되는데, 허용 여부는 문서로 확인되지 않는다. 실제 호출로 검증하기 전에는 서버 프록시를 가정하는 편이 안전하다. 이 문장은 추론이다.
- 1080×1350 JPEG 리사이즈 시 `=w1080-h1350-c`로 서버 측 크롭을 받을 수 있다는 점은 위 파라미터 설명에서 도출한 것이다. 이 조합의 JPEG 반환은 「미확인」: 응답 포맷 지정 규칙이 문서에 없다.

## 3. OAuth

- 스코프: `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`. 설명은 "세션 생성·조회·삭제와 세션의 미디어 목록 조회". https://developers.google.com/photos/overview/authorization
- 분류(sensitive/restricted): 「미확인」. 같은 페이지가 분류를 적지 않고, 스코프 목록 페이지(https://developers.google.com/identity/protocols/oauth2/scopes)의 Picker 항목은 읽지 못했다.
- Photos API를 쓰는 앱은 OAuth 검증 심사를 통과해야 한다고 명시돼 있다. https://developers.google.com/photos/overview/authorization
- 민감 스코프 검증은 최대 10일이 걸리고, 스코프별 상세 사유, 시연 영상, 게시된 브랜딩 상태가 필요하다. 제한(restricted) 스코프의 보안 평가는 별도 문서로 안내된다. https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- 미검증 앱: 경고 화면이 뜨고, 검증 전까지 신규 사용자 100명으로 제한된다. https://support.google.com/cloud/answer/7454865 (이 페이지가 100명 상한을 명시한다. production-readiness 문서는 수치를 적지 않는다.)
- 개발·테스트 단계 앱은 검증이 필요 없다는 문구가 같은 support 페이지에 있다.

## 4. Firebase Auth와 증분 스코프

- Firebase: Google provider에 `addScope`로 스코프를 더하고, 로그인 결과에서 `GoogleAuthProvider.credentialFromResult(result)`의 `accessToken`으로 Google access token을 얻는다. refresh token은 문서에 없다. https://firebase.google.com/docs/auth/web/google-signin
- `linkWithPopup(auth.currentUser, provider)` 예제는 있으나 access token 반환 여부는 해당 페이지가 설명하지 않는다. https://firebase.google.com/docs/auth/web/account-linking
- `reauthenticateWithPopup`은 조사한 Firebase 페이지에 나오지 않는다(재인증은 `reauthenticateWithCredential`만 기술). https://firebase.google.com/docs/auth/web/manage-users . 따라서 이 메서드로 스코프를 추가할 수 있는지는 「미확인」.
- Google Identity Services 토큰 모델: `initTokenClient()`로 클라이언트를 만들고 사용자 클릭에서 `requestAccessToken()`을 호출한다. "토큰 모델에서는 사용자별 refresh token을 서버에 저장할 필요가 없다"고 명시한다. access token은 수명이 짧아 만료되면 사용자 동작으로 다시 요청한다. https://developers.google.com/identity/oauth2/web/guides/use-token-model
- 권장 방식: 서버 refresh token 없이 짧은 token을 받는 목적에는 GIS 토큰 모델이 문서상 직접 해당한다. Firebase 경로를 권장한다는 문구는 찾지 못했다(「미확인」). 이 문장의 선택은 추론이다.
- 같은 OAuth 클라이언트·동의 화면에 스코프를 더했을 때 기존 Firebase 로그인에 미치는 영향: 「미확인」. 1차 자료에서 직접 설명하는 문서를 찾지 못했다. 다만 동의 화면에 민감 스코프를 구성하지 않으면 경고 화면이 뜬다는 점은 위 support 페이지에 있다.

## 5. 앨범 지정과 공유 앨범

- Library API: `photoslibrary.readonly`, `photoslibrary.sharing`, `photoslibrary`가 제거됐다. 이 스코프에만 의존한 호출은 2025-03-31 이후 `403 PERMISSION_DENIED`를 반환한다. 공유 앨범 기능(share, unshare, get, join, leave, list)도 같은 403이다. 남은 조회는 앱이 만든 콘텐츠로 한정된다. https://developers.google.com/photos/support/updates
- Picker 세션 설정에서 문서화된 옵션은 `maxItemCount`뿐이다. 앨범 지정·미디어 종류 필터는 REST 레퍼런스에 없다(「미확인」이 아니라 문서상 부재). https://developers.google.com/photos/picker/reference/rest/v1/sessions
- 선택 UI: 항상 최신 사진을 보여 주고, 앨범·즐겨찾기 같은 분류는 직접 노출되지 않으며 키워드·날짜·장소·앨범 제목 검색으로 좁힌다. 비디오도 검색 결과에 나온다. https://developers.google.com/photos/picker/guides/picking-experience
- 가입한 공유 앨범 항목을 선택할 수 있는지: 「미확인」. 같은 문서가 공유 앨범을 언급하지 않는다. 구현 전에 실제 계정으로 검증해야 한다.

## 6. 한도와 약관

- `maxItemCount`: 문자열, 기본 2000, 2000 초과는 2000으로 보정, 음수는 `INVALID_ARGUMENT`. 8장 제한은 `pickingConfig.maxItemCount: "8"`로 설정할 수 있다. 서버에서도 개수를 다시 검증해야 한다는 점은 이 설계의 판단이다. https://developers.google.com/photos/picker/reference/rest/v1/sessions
- 요청 쿼터: Picker API 프로젝트당 분당 100,000건, `baseUrl` 바이트 요청은 분당 1,000,000건, 초과 시 429. https://developers.google.com/photos/overview/api-limits-quotas (WebSearch 요약으로 확인한 수치이며 페이지 본문을 직접 읽지는 않았다. 「부분 미확인」)
- 세션 수: 상한 수치는 문서에 없다. 사용자당 세션이 너무 많으면 `RESOURCE_EXHAUSTED`가 반환되므로 `sessions.delete`로 정리하라고 한다. https://developers.google.com/photos/picker/guides/sessions , https://developers.google.com/photos/picker/reference/rest/v1/sessions/create
- 비디오 제외: 요청 단계 필터는 없다. 응답의 `type`이 `VIDEO`인 항목을 앱에서 걸러야 한다. 이는 위 필드 문서에서 도출한 것이다.
- 약관(https://developers.google.com/photos/support/api-policy): 개인적 성격이 아닌 미디어를 저장·제공하는 데 Photos API를 쓰지 않는다. 사용자 데이터 사용은 화면에 드러나는 기능으로 한정한다. 토큰은 저장 시 암호화한다. 사용자가 요청하면 데이터를 삭제하고, 삭제 방법을 안내하는 도움말을 제공해야 한다. 한정된 콘텐츠를 한시적으로 받는 용례(인쇄, 편집, 소셜)는 Picker를 써야 한다.
- 캐시 제한: "60분을 넘겨 캐시하지 않는다", "`baseUrl`을 저장하지 않는다"는 문구는 best-practices에 있으나, 해당 캐시 절이 Library API 전용으로 표기돼 Picker에 적용되는지는 「미확인」. https://developers.google.com/photos/overview/best-practices
- 우리 용도(운영진이 직접 고른 사진을 리사이즈해 Firestore에 저장)가 위 정책의 "개인적 성격이 아닌 미디어" 조항이나 보관 조항에 걸리는지: 「미확인」. 단체 행사 사진이므로 해석이 갈릴 수 있어, 정책 문구 판단이 필요하다.

## 7. Cloud Console 단계

출처는 https://developers.google.com/photos/overview/configure-your-app 이다.

1. 프로젝트를 선택하거나 만든다. APIs & Services > Library에서 Photos 관련 API를 찾아 Enable한다. "Google Picker API"는 다른 제품이다. 이 페이지는 "Photos Picker API"라는 정확한 이름을 직접 적지 않는다(「미확인」). 목록에서 이름을 확인해야 한다.
2. APIs & Services > Credentials에서 OAuth 클라이언트 ID(Web application)를 만든다. Authorized JavaScript origins에 배포·로컬 오리진을 넣는다(와일드카드 불가).
3. 동의 화면에 `photospicker.mediaitems.readonly`를 추가한다. 이 단계의 세부 화면은 위 페이지가 다루지 않는다(「미확인」). 스코프 분류는 추가할 때 콘솔에 표시된다.
4. 공개 사용 전에 앱 검증을 거친다. 검증 전에는 "Unverified app" 경고와 신규 사용자 100명 제한이 적용된다.
5. Firebase Auth와 같은 프로젝트·클라이언트를 쓸 때의 Authorized domains 영향은 「미확인」.

## 구현 전 실측 필요 항목

1. `baseUrl`을 브라우저에서 Bearer 헤더로 fetch할 때 CORS 통과 여부.
2. 가입한 공유 앨범 항목이 선택 UI(검색)에 나오는지.
3. 스코프 분류와 검증 부담(Cloud Console 표시).
4. `=w1080-h1350-c` 응답이 JPEG인지(mimeType 확인).
5. Firebase `addScope` 팝업 재로그인과 GIS `requestAccessToken` 중 어느 쪽이 기존 로그인 UX를 덜 깨는지.
