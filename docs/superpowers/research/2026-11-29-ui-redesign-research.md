# 편집실 화면 개편 참고 조사

- 작성일: 2026-11-29
- 기준: `main@522a5d6`, 화면 캡처 `test-results/screens/*-1280.png`·`*-390.png`
- 상위 문서: [편집실 설계 명세](../specs/2026-11-28-newsroom-design.md) §11.2, [화면 구성 개편 설계](../specs/2026-11-28-editorial-redesign-design.md)
- 성격: 조사 자료다. 결정은 설계 명세에서 한다.

출처는 공식 디자인 시스템 문서, W3C 명세, 패키지에 배포된 토큰 파일이다. 문서 페이지는 2026-11-29에 직접 열어 확인했다. 인용문은 요지를 옮긴 것이므로, 명세에 문구를 그대로 쓰려면 원문을 다시 확인한다. 대비값은 WCAG 2.x 상대 휘도 공식으로 직접 계산했다.

## 1. 결론: 편집실에 적용할 권장안

「차분한 작업 도구」 방향(옅은 회색 바탕, 흰 패널, 1px 선, 모서리 8px, 팝오버에만 그림자, Pretendard 단일 글꼴)은 Polaris·Primer·SEED·Atlassian의 실제 값과 맞는다. 그대로 쓰면 접근성 기준을 넘지 못하는 곳이 세 군데 있다.

1. `#E4E4E7` 선을 입력란·체크박스 테두리에도 쓰면 WCAG 1.4.11(3:1)을 넘지 못한다. 흰 바탕에서 1.27:1이다. 패널 선과 컨트롤 테두리를 서로 다른 토큰으로 나눈다(§1.4, §6.2).
2. 보조 글자색으로 흔히 쓰는 zinc-500 `#71717A`는 `#F7F7F8` 위에서 4.51:1이다. 기준을 겨우 넘고, hover 바탕(`#F4F4F5`) 위에서는 4.40:1로 기준에 못 미친다. 보조 글자는 zinc-600 `#52525B`(7.22:1)로 정한다.
3. 흰 패널과 `#F7F7F8` 바탕의 대비는 1.07:1이다. 구역은 바탕색 차이가 아니라 선과 간격으로 나뉜다. 그래서 패널을 겹겹이 쓰지 않는다.

### 1.1 행사 상세

1. 한 페이지를 **탭 5개**(개요 · 일정·글 · 회의 · 운영 · 후기)로 나눈다. 만족도는 후기 탭에 넣는다.
   - 근거: Carbon은 폼·설정을 탭의 적합한 용도로 든다. Atlassian은 "동시에 볼 필요가 없는 독립된 정보"에 탭을 쓰라고 한다.
   - 편집실의 구역은 행사 전(개요·일정·글), 행사 중(회의·운영), 행사 후(후기)로 쓰는 때가 다르다.
   - 탭은 이미 있는 `src/shared/ui/tabs.tsx`(Radix Tabs)를 쓴다.
2. 탭 위 **머리 영역**에 요약을 둔다: 행사명, 날짜·장소, 행사 색, 다음 게시 단계와 상태, 「확정 필요」 경고 수. Atlassian은 "중요한 정보는 탭 밖에 두라"고 한다. GOV.UK는 탭이 내용을 숨긴다고 경고한다.
3. 탭 상태는 URL(`?tab=schedule` 등)에 남긴다. Primer UnderlineNav는 탭마다 URL을 갖게 하라고 한다. 새로 고치거나 링크를 공유해도 같은 탭이 열린다.
4. **「공개 확정」 체크박스 13개를 없앤다.** 확정되지 않은 필드에만 「미확정」 태그(아이콘+글자)를 붙인다. 근거는 Carbon의 "적은 쪽만 표시한다"는 필수/선택 표시 원칙이다.
   - 공개 정보 머리에 「확정 7/13」 요약과 「모두 확정」 동작을 둔다.
   - 필드별 확정은 태그 옆의 작은 「확정」 버튼이나 행 메뉴로 한다.
   - 이 패턴을 직접 다룬 공식 지침은 찾지 못했다. 위 원칙을 옮겨 쓴 유추다(§3.6).
5. 저장 버튼은 **탭마다 하나**만 둔다. 개요 탭의 「개요 저장」과 운영 탭의 「운영 정보 저장」은 같은 탭 안에서 하나로 합친다.
   - 저장하지 않은 변경이 있으면 탭 이름에 점 표시를 하고, 화면 아래에 저장 바를 띄운다(§1.3과 같은 규칙).
6. 「행사 삭제」는 운영 탭 맨 아래 **위험 구역**에 둔다. 지금의 「정말 삭제」·「취소」 제자리 확인(명세 §8.2)은 유지한다. 근거는 Primer Delete 패턴의 "영향이 큰 삭제는 danger zone에 둔다"이다.

### 1.2 글 상세

1. 1280px에서는 **카드 단위로 미리보기와 편집 칸을 나란히** 둔다. 각 행이 「카드 n 미리보기 | 제목·본문·대체 텍스트」다. 캡션과 스레드 본문은 아래에 이어 붙인다.
   - 지금은 미리보기 3장이 위에, 편집 칸 9개가 1,000px 아래에 있어 고친 결과를 보려면 스크롤을 오가야 한다.
2. 오른쪽 열(약 320px)은 **sticky 결정 패널**로 만든다. 상태 배지, 검사 결과, 예약 일시, 발행 방식, 「승인」·「반려」를 담는다.
   - 근거: Primer PageLayout의 Pane은 `sticky`를 지원한다. Shopify 상세 화면도 폼을 왼쪽, 보조 카드를 오른쪽에 둔다.
3. 결정 버튼은 **「승인」(primary) 하나와 「반려」(secondary)**로 둔다. 「반려」에서 빨간 테두리를 뺀다.
   - 반려는 되돌릴 수 있는 상태 변경이지 파괴 동작이 아니다. Carbon은 danger 스타일을 파괴 동작에만 쓰고 primary와 danger ghost를 함께 쓰지 말라고 한다. GOV.UK는 경고 버튼을 "쉽게 되돌릴 수 없는 결과"에만 쓰라고 한다.
4. 「다시 만들기」는 결정 동작이 아니므로 결정 패널에서 빼서 「AI로 다시 쓰기」 영역으로 옮긴다. 한 영역에 primary는 하나다(Primer·Carbon·Atlassian 공통).
5. 「수정 저장」은 편집 영역의 저장 바로 옮긴다. 저장하지 않은 수정이 있을 때 「승인」을 누르면 버튼을 비활성화하지 않는다. 대신 "저장하지 않은 수정이 있습니다"를 알리고 「저장하고 승인」을 제안한다. Primer는 비활성 제출 버튼을 권하지 않는다.
6. 운영진 메모·게시 기록은 결정 패널 아래, 접히는 보조 영역에 둔다.
7. 390px에서는 **「편집」·「미리보기」 탭**으로 바꾸고, 「승인」·「반려」는 화면 아래 고정 바에 둔다.
   - 지금 390px 화면에서 승인 버튼은 약 4,500px 아래에 있다.
   - 근거: Primer는 좁은 화면에서 한 열로 바꾸고 pane과 본문을 한 번에 하나씩 보여 주는 방식을 든다.
   - 고정 바가 포커스를 가리면 안 된다(WCAG 2.4.11). `scroll-padding-bottom`을 바 높이만큼 준다(W3C 기법 C43).

### 1.3 설정

1. 한 페이지 9개 섹션을 **왼쪽 메뉴와 하위 화면 4개**로 나눈다. 지금 왼쪽 목차는 같은 페이지 안의 앵커라 화면이 계속 길다.

   | 하위 화면 | 담는 섹션 |
   | --- | --- |
   | 운영진 | 운영진 |
   | 글 품질 | 문체 샘플, 금지 표현, 소식 출처 |
   | 자동화 | 자동 일정, 입력 제한, Claude 사용량 |
   | 연결 | Meta 연결, Google 연결 |

   - 근거: Primer는 메뉴가 크면 탭 대신 NavList를 쓰라고 한다. GOV.UK는 탭을 페이지 이동 수단으로 쓰지 말라고 한다.
   - 묶는 방식은 설계자 판단이다.
2. 저장 방식은 셋으로 나눈다. Primer Saving 패턴의 "한 폼에 명시적 저장과 자동 저장을 섞지 않는다", "폼·페이지당 저장 버튼 하나"를 따른다.
   - 목록 추가·삭제(운영진 이메일, 문체 샘플)는 누르는 즉시 반영하고 저장 버튼을 두지 않는다.
   - 값 입력 폼(금지 표현, 소식 출처, 자동 일정, 입력 제한, 월 한도)은 하위 화면마다 저장 버튼을 하나만 둔다.
   - 연결 상태는 읽기 전용이라 저장 버튼이 없다.
3. 변경이 생기면 **아래 고정 저장 바**를 띄운다: 「저장하지 않은 변경이 있습니다」 · 「되돌리기」 · 「저장」.
   - 다른 화면으로 나갈 때는 확인을 받고, 브라우저를 닫을 때는 `beforeunload`로 막는다.
   - 근거: Shopify Save Bar는 변경이 있을 때만 나타나고 Save·Discard와 이탈 확인을 제공한다. Primer도 `beforeunload` 경고를 든다.
4. 왼쪽 목차의 「Google Calendar 연결」과 섹션 제목 「Google 연결」이 서로 다르다. 개편할 때 하나로 맞춘다(캡처 `settings-1280.png`에서 확인).

### 1.4 공통 토큰

1. 패널 선(장식)과 컨트롤 테두리(입력·체크박스·라디오·select)를 나눈다.
   - 패널 선 `#E4E4E7`은 구역을 나눌 뿐 컴포넌트를 식별하는 정보가 아니므로 1.4.11 대상이 아니다.
   - 컨트롤 테두리는 3:1 이상이어야 한다. 권장값은 `#8A8A93`이고, 흰 바탕 3.42:1, `#F7F7F8` 3.20:1이다.
   - shadcn 기본 `--input`(neutral-200 계열 ≈ `#E5E5E5`)은 기준에 못 미치므로 덮어쓴다.
2. 글자 단계는 크기와 굵기를 **같이** 바꾼다: 페이지 제목 24/700, 구역 제목 18/600, 소구역 15/600, 라벨 14/500, 본문 15/400, 도움말 13/400 보조색.
   - 지금은 라벨·소제목·도움말이 모두 12~13px이라 구역이 구분되지 않는다(확인된 문제 4).
3. 간격은 4px 격자를 쓴다: 4·8·12·16·24·32·48. 필드 사이 16, 필드 묶음 사이 24, 구역 사이 32~48이다.
4. 모서리는 패널 8px, 입력·버튼 6px, 배지 4px로 둔다. Atlassian(입력·버튼 6, 카드 8)과 Primer(기본 6)를 따른다.
5. 날짜·시각·숫자에 쓰는 고정폭 글꼴(`--font-mono`, Google Sans Code)을 Pretendard의 `tnum`(`font-variant-numeric: tabular-nums`)으로 바꾼다.
   - 지금은 「Builder Day 부산 (예시) · 만든 시각」처럼 한글이 섞인 줄에도 고정폭 글꼴이 걸려 있다(`post-detail-1280.png`).
   - Pretendard는 `tnum`을 지원한다.
6. 상태 배지는 지금처럼 **아이콘+글자+색**을 유지한다. 지금 배지 색 6가지는 흰 바탕과 `#F7F7F8` 위에서 모두 6.7:1 이상이다(§6.2).

## 2. 지금 화면에서 확인한 문제

| 화면 | 관찰 | 근거 캡처 |
| --- | --- | --- |
| 행사 상세 | 1280px 높이 5,184px, 390px 높이 7,884px. 개요 → 일정·글 → 회의 → 운영 → 행사 삭제 → 후기 재료 → 만족도가 한 열로 이어진다. 왼쪽 목차는 있지만 같은 페이지 앵커다. | `event-detail-1280.png`, `event-detail-390.png` |
| 행사 상세 | 공개 정보 13개 필드마다 「공개 확정」 체크박스가 붙어 입력란과 체크박스가 지그재그로 섞인다. 저장 버튼이 「개요 저장」·「운영 정보 저장」·「후기 재료 저장」 셋이다. | 같음 |
| 행사 상세 | 「행사 삭제」가 운영 정보와 후기 재료 사이에 있다. | 같음 |
| 글 상세 | 1280px 높이 2,722px. 미리보기(위)와 편집 칸(아래 「편집」)이 떨어져 있다. 「승인」·「반려」(빨간 테두리)·「다시 만들기」가 오른쪽 열 중간에 나란히 있고, 「수정 저장」은 왼쪽 맨 아래에 있다. | `post-detail-1280.png` |
| 글 상세 | 390px 높이 4,953px. 승인 버튼은 약 4,500px 아래에 있다. | `post-detail-390.png` |
| 설정 | 1280px 높이 3,452px. 섹션 9개에 「저장」 버튼 5개가 있고, 「추가」·「샘플 추가」는 따로 있다. 목차 「Google Calendar 연결」과 제목 「Google 연결」이 다르다. | `settings-1280.png` |
| 공통 | 라벨(굵게 12~13px)과 도움말(보통 12~13px)의 크기가 같아 구분이 굵기에만 기대고, 구역 제목(15~18px)과의 차이도 작다. | 위 캡처 전부 |

## 3. 주제별 근거

### 3.1 긴 폼 화면 나누기: 탭, 섹션 목차, 단계, 아코디언

| 방식 | 쓰는 때 | 쓰지 않는 때 | 출처 |
| --- | --- | --- | --- |
| 탭 | 관련은 있지만 동시에 볼 필요가 없는 독립 정보. 폼·설정·대시보드 | 비교해야 하는 정보, 순서가 있는 단계, 페이지 이동 | [Carbon Tabs](https://carbondesignsystem.com/components/tabs/usage/), [Atlassian Tabs](https://atlassian.design/components/tabs/usage), [GOV.UK Tabs](https://design-system.service.gov.uk/components/tabs/) |
| 단계(progress indicator) | 3단계 이상의 순서 있는 흐름(긴 신청서, 온보딩) | 3단계 미만, 순서와 무관한 단계, 조건에 따라 단계 수가 바뀌는 흐름 | [Carbon Progress indicator](https://carbondesignsystem.com/components/progress-indicator/usage/) |
| 한 페이지 한 질문 | 일반 사용자 대상 신청 흐름 | (내부 도구의 반복 편집에는 맞지 않는다: 설계자 판단) | [GOV.UK Question pages](https://design-system.service.gov.uk/patterns/question-pages/) |
| 아코디언 | 사용자가 일부만 필요한 긴 내용 | 모든 사용자가 봐야 하는 내용, 질문을 나누는 용도, 중첩 | [GOV.UK Accordion](https://design-system.service.gov.uk/components/accordion/) |
| 섹션 목차(앵커) | 한 페이지에 제목으로 나눈 긴 내용 | (화면 길이는 줄지 않는다) | GOV.UK Tabs·Accordion이 대안으로 제시 |
| NavList + 하위 화면 | 메뉴가 크거나 위계가 있을 때 | – | [Primer UnderlineNav](https://primer.style/product/components/underline-nav/guidelines/) (NavList 안내 페이지는 열리지 않아 미확인) |

- GOV.UK: "탭은 내용을 숨기고, 모든 사람이 탭을 알아보거나 작동 방식을 이해하지는 않는다." 반대로 "케이스워커처럼 자주 쓰는 사용자"에게는 맞을 수 있다고 한다. 편집실 운영진 6명은 자주 쓰는 사용자에 해당한다.
- Atlassian: 탭 수를 적게 유지하고, 중요한 정보는 탭 밖에 둔다. 「Part 1 / Part 2」처럼 모호한 묶음을 탭으로 만들지 않는다.
- Primer UnderlineNav: 탭은 영향을 주는 내용 바로 위에 두고, 탭마다 URL을 둔다. 탭을 두 단계 넘게 겹치지 않는다.
- Shopify: 입력이 5개를 넘으면 제목을 단 섹션이나 여러 카드로 나눈다. 큰 폼은 모달이 아닌 전용 페이지에 둔다([Shopify Forms](https://shopify.dev/docs/apps/design/user-experience/forms)).

편집실 적용: 행사 상세는 탭(§1.1), 설정은 NavList와 하위 화면(§1.3)이다. 회의록처럼 한 번에 끝까지 쓰는 화면은 지금의 한 페이지를 유지한다.

### 3.2 설정 저장 방식과 저장하지 않은 변경

- **Primer Saving** ([primer.style/ui-patterns/saving](https://primer.style/ui-patterns/saving)):
  - 명시적 저장이 기본이고, 한 폼에 명시적 저장과 자동 저장을 섞지 않는다.
  - 텍스트 입력·체크박스·라디오·기본 select는 명시적 저장이다. 토글 스위치·segmented control은 자동 저장이다.
  - 폼·페이지당 저장 버튼은 하나다. 폼이 유효하지 않거나 바뀐 것이 없어도 버튼을 켜 둔다. 모든 필드가 자동 저장이면 저장 버튼을 두지 않는다.
  - "저장 안 됨" 전용 표시는 없다. 페이지를 떠날 때 `beforeunload`로 경고한다.
  - 버튼 위치: 폼은 왼쪽 아래 Save, 그 오른쪽에 Cancel이다. 대화상자는 오른쪽 아래, Cancel이 왼쪽이다.
- **Primer Forms** ([primer.style/product/ui-patterns/forms](https://primer.style/product/ui-patterns/forms/)): 비활성 제출 버튼을 권하지 않는다.
- **Shopify Save Bar** ([shopify.dev/docs/api/app-bridge-library/apis/save-bar](https://shopify.dev/docs/api/app-bridge-library/apis/save-bar)):
  - `data-save-bar` 폼에 변경이 생기면 저장 바가 자동으로 나타난다. Save는 submit, Discard는 reset을 일으킨다.
  - `leaveConfirmation()`으로 이탈 전에 확인한다.
  - Shopify Forms 문서는 관리 화면에서 자동 저장이 표준 저장 방식과 어긋난다고 말한다.
- **Shopify 상세 템플릿** ([shopify.dev/docs/api/app-home/patterns/templates/details](https://shopify.dev/docs/api/app-home/patterns/templates/details)): 페이지를 섹션으로 나누고, 섹션 전체에 관한 설명·동작은 섹션 머리에 둔다.
- 미확인:
  - Carbon Forms pattern은 저장 방식을 다루지 않는다.
  - Atlassian Forms pattern 페이지(https://atlassian.design/patterns/forms)는 404였다.
  - GitHub·Vercel 실제 설정 화면이 섹션마다 저장 버튼을 두는지는 공개 문서로 확인하지 못했다.

편집실 적용: 하위 화면 하나가 폼 하나이고 저장 버튼도 하나다. 변경이 있을 때만 저장 바를 보인다. 목록 추가·삭제는 즉시 반영한다. 이렇게 하면 "섹션별 저장"과 "페이지 전체 저장"의 장점을 함께 얻는다. 저장 범위가 화면 하나로 좁아 어느 값이 저장되는지 분명하고, 버튼도 하나다.

### 3.3 편집과 미리보기 분할

- **Primer PageLayout** ([primer.style/product/components/page-layout](https://primer.style/product/components/page-layout/)):
  - Header, Content(`main`), Pane, Footer와 선택형 Sidebar로 이뤄진다.
  - Pane은 앞·뒤 어느 쪽에나 둘 수 있고 화면 폭별 값을 받는다. `sticky`(sticky 헤더가 있으면 `offsetHeader`)와 `resizable`을 지원한다. 최소 폭은 256px이다.
  - Sidebar는 768px 미만에서 전체 화면으로 바뀐다.
- **Primer Layout** ([primer.style/product/getting-started/foundations/layout](https://primer.style/product/getting-started/foundations/layout/)):
  - 좁은 화면은 한 열로 둔다.
  - pane을 bottom sheet로 열거나, pane과 본문을 한 번에 하나씩 보여 준다.
  - 링크가 많은 pane은 본문 위로 쌓지 않는다.
  - split page layout의 pane은 왼쪽에 붙인다. 오른쪽 pane은 스크롤바가 페이지 스크롤바와 겹쳐 권하지 않는다.
  - 편집실 글 상세의 오른쪽 결정 패널은 스크롤이 거의 없는 짧은 패널이라, 페이지 스크롤에 붙는 sticky로 두면 이 문제가 생기지 않는다. 이는 설계자 판단이다.
- **Shopify Layout** ([shopify.dev/docs/apps/design/layout](https://shopify.dev/docs/apps/design/layout)): 시각 편집기는 "실시간 미리보기를 위해 두 열 레이아웃"을 쓴다. 설정 페이지는 좁은 왼쪽 열(제목·설명)과 넓은 오른쪽 열(필드)을 쓴다.
- GitHub 댓글 편집기의 Write/Preview 탭은 좁은 공간에서 편집과 미리보기를 번갈아 보이는 실제 예다([GitHub Docs](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/quickstart-for-writing-on-github)). 좁은 화면 동작 명세는 미확인이다.
- sticky 미리보기 패널을 다룬 별도 지침은 Primer `sticky` 속성 말고는 찾지 못했다.

### 3.4 주요 동작 버튼 위치

| 지침 | 출처 |
| --- | --- |
| 한 페이지(또는 영역)에 primary 버튼은 하나 | [Primer Button](https://primer.style/product/components/button/guidelines), [Carbon Button](https://carbondesignsystem.com/components/button/usage/), [Atlassian Button](https://atlassian.design/components/button/usage), [Shopify Title bar](https://shopify.dev/docs/api/app-home/app-bridge-web-components/title-bar), [GOV.UK Button](https://design-system.service.gov.uk/components/button/) |
| 전체 페이지 폼은 왼쪽 정렬이고 primary가 왼쪽. 대화상자·마법사는 오른쪽 정렬이고 primary가 오른쪽 | Atlassian Button, [Carbon Forms pattern](https://carbondesignsystem.com/patterns/forms-pattern/), GOV.UK Button |
| Primer는 ButtonGroup 끝에 primary를 두라고 한다. 같은 Primer의 Saving 패턴은 폼에서 Save를 왼쪽에 둔다(문서 사이에 차이가 있다) | Primer Button, Primer Saving |
| danger 스타일은 파괴 동작에만 쓴다. primary와 danger ghost를 함께 쓰지 않는다. danger 버튼에는 항상 글자를 붙인다 | Carbon Button |
| 경고 버튼은 쉽게 되돌릴 수 없는 결과에만 쓴다. 첫 단계는 일반 버튼, 최종 확인만 경고 버튼이다. 빨간색에만 기대지 않는다 | GOV.UK Button |
| 영향이 큰 삭제는 설정의 danger zone에 둔다. 영향에 비례해 마찰을 둔다(되돌릴 수 있으면 확인 없이 되돌리기 제공, 한 리소스는 간단한 대화상자, 넓고 되돌릴 수 없으면 이름 입력 확인). 확인 버튼은 「삭제」처럼 동작 이름으로 쓰고 "확실합니까?"는 피한다 | [Primer Delete](https://primer.style/product/scenario-patterns/delete/), [Primer ConfirmationDialog](https://primer.style/product/components/confirmation-dialog/guidelines/) |
| 삭제는 secondary actions에 두고 모달로 확인한다 | Shopify 상세 템플릿 |

- 승인·반려 같은 결정 동작의 위치를 직접 다룬 공식 지침은 찾지 못했다(미확인).
- §1.2의 권장(결정 패널에 primary 「승인」 하나, 「반려」는 secondary)은 위의 "primary 하나", "danger는 파괴 동작에만"에서 유추한 것이다.

### 3.5 정보 위계: 글자·간격·패널·선

| 시스템 | 본문 기준 | 제목 단계 | 간격 단계 |
| --- | --- | --- | --- |
| Primer | Body M 14/1.5("기본 UI 글자"), Body L 16 | Title S 16/600, M 20/600, L 32/600 | 4·8·12·16·20·24·32… |
| Carbon(productive) | body-01 14/20, label·helper 12/16 | heading-02 16/24, 03 20/28, 04 28/36 | 2·4·8·12·16·24·32·40·48 |
| Atlassian | body 14/20, body.large 16/24 | s 16/20, m 20/24, l 24/28 | 8px 기준(space.100=8). 작은 UI는 8 이하, 카드·버튼 12~24, 레이아웃 32 이상 |
| Polaris | 13·14px 중심 | 20·24 등 | 4px 격자 |
| Radix Themes | size 2 14/20, size 3 16/24 | size 5 20/28, 6 24/30 | 4·8·12·16·24·32·40·48·64 |

출처: [Primer Typography](https://primer.style/product/primitives/typography/), [Carbon Type sets](https://carbondesignsystem.com/elements/typography/type-sets/), [Carbon Spacing](https://carbondesignsystem.com/elements/spacing/overview/), [Atlassian Typography](https://atlassian.design/foundations/typography), [Atlassian Spacing](https://atlassian.design/foundations/spacing), `@shopify/polaris-tokens@9.4.2`, `@radix-ui/themes@3.2.1/tokens/base.css`.

패널·선·그림자:
- **Atlassian Elevation** ([atlassian.design/foundations/elevation](https://atlassian.design/foundations/elevation)):
  - 기본 surface는 평평하다.
  - 그림자가 있는 raised는 "옮길 수 있는 카드"에만 쓴다. overlay 그림자는 모달·드롭다운·떠 있는 도구막대에 쓴다.
  - 정적인 카드에는 그림자를 쓰지 않는다. 「그림자는 팝오버에만」과 같은 결론이다.
- **Atlassian Radius**: 배지 2, 태그·툴팁 4, 버튼·입력 6, 카드·드롭다운 8, 모달·표 12px.
- **Shopify Layout**: 대부분의 내용은 카드 같은 컨테이너에 두고, 섹션마다 제목을 단다. 카드 하나에 primary는 최대 하나다. 문단을 바탕에 바로 두지 않는다.
- **Primer Forms**: 필드는 기본적으로 세로로 쌓는다. 세로 공간을 줄이려고 여러 열로 흘리지 않는다. 밀접한 필드는 라벨을 달고 시각적으로 묶는다.
  - 행사 개요의 2열 필드 배치는 이 지침과 어긋난다. 탭으로 나누면 한 열로 바꿔도 길이가 감당된다.
- **Linear**:
  - [How we redesigned the Linear UI](https://linear.app/now/how-we-redesigned-the-linear-ui): 색(크롬)을 줄여 중립적인 외형으로 돌아갔다. 라이트 모드의 글자·아이콘을 더 진하게 했다. 사이드바·탭·헤더·패널의 시각적 잡음을 줄였다.
  - [Behind the latest design refresh](https://linear.app/now/behind-the-latest-design-refresh): 늘어난 구분선을 줄이고, 사이드바를 몇 단계 어둡게 해 본문을 앞세웠다.

편집실 적용: 패널은 "저장 단위 하나 = 패널 하나"로 쓰고 패널 안에 패널을 넣지 않는다. 패널 안의 소구역은 선이 아니라 소제목과 24px 간격으로 나눈다. 표·목록의 행 구분에만 선을 쓴다.

### 3.6 필드별 상태(「공개 확정」)를 덜 번잡하게

- **필수/선택 표시** ([Carbon Forms pattern](https://carbondesignsystem.com/patterns/forms-pattern/)): 대부분이 필수면 선택 필드에만 「(optional)」을, 대부분이 선택이면 필수 필드에만 「(required)」를 붙인다. 표시 방식은 제품 전체에서 하나로 정한다.
- **GOV.UK** ([Question pages](https://design-system.service.gov.uk/patterns/question-pages/)): 선택 필드에 「(optional)」을 붙이고 별표를 쓰지 않는다.
- **Carbon 읽기 전용** ([Read-only states](https://carbondesignsystem.com/patterns/read-only-states-pattern/)): 읽어야 하는 값에 disabled를 쓰지 않는다. 읽기 전용은 포커스와 읽기가 가능하다.
- 필드마다 체크박스로 상태를 다는 방식과 배지로 다는 방식을 비교한 공식 지침은 찾지 못했다(미확인).

편집실 적용(유추):
1. 행사가 진행될수록 확정 필드가 다수가 된다. 그래서 「미확정」만 태그로 표시한다.
2. 상태 변경은 공개 정보 머리의 「모두 확정」과 필드별 「확정」 버튼으로 한다. 이 동작은 값 저장과 별개의 즉시 동작이다.
   - 즉시 동작이면 Primer "명시적·자동 저장을 섞지 않는다"와 충돌하므로, 확정 버튼을 폼 밖 동작으로 분명히 보여야 한다.
   - 반대로 확정도 폼 저장에 포함한다면, 버튼은 체크 표시만 바꾸고 저장 바로 함께 저장한다. 둘 중 하나는 설계에서 정한다.
3. 값이 바뀐 확정 필드는 다시 「미확정」으로 돌아가는지 정해야 한다. 지금 명세 §8.3은 미게시 글에 「재확인 필요」를 띄운다고만 쓴다.

### 3.7 상태 배지와 태그: 색에만 기대지 않기

- **Carbon Status indicator** ([pattern](https://carbondesignsystem.com/patterns/status-indicator-pattern/)): 색만으로 상태를 전달하기에는 부족하다. 색·모양·기호 중 둘 이상을 쓰고, 아이콘과 글자를 함께 쓴다. 상태 색은 3:1 이상이다.
  - 같은 페이지 안에 "WCAG 준수에는 셋이 필요하다"는 문장도 있어 내용이 일관되지 않다.
- **Atlassian Lozenge** ([usage](https://atlassian.design/components/lozenge/usage)): 중요한 속성을 색만으로 나타내지 말고 분명한 글자와 필요하면 아이콘을 쓴다. 로젠지는 누를 수 없다.
- **Shopify Badge** ([badge](https://shopify.dev/docs/api/app-home/web-components/feedback-and-status-indicators/badge)): 톤은 neutral·info·success·caution·warning·critical이고 아이콘은 선택이다. 글자는 1~2단어다. 같은 상태에는 앱 전체에서 같은 톤을 쓴다.
- **Primer StateLabel** ([accessibility](https://primer.style/product/components/state-label/accessibility/)): 아이콘에 대체 텍스트를 붙인다. 글자는 4.5:1, 아이콘은 3:1이다. 상태와 글자를 제품 전체에서 일관되게 쓴다.
- **WCAG 1.4.1**: 색을 정보 전달의 유일한 시각 수단으로 쓰지 않는다.

편집실의 `STATUS_STYLE`(`src/shared/ui/tokens.ts`)은 이미 아이콘+글자+색이다. 행사 색은 지금처럼 이름과 함께 보인다. 행사 목록·달력에서 색 점만 쓰는 곳이 있으면 행사명을 같이 둔다.

## 4. 한국어 타이포그래피

| 출처 | 본문 | 줄 간격 | 자간 | 비고 |
| --- | --- | --- | --- | --- |
| [KRDS 타이포그래피](https://www.krds.go.kr/html/site/style/style_03.html) | 기본 17px, 최소 16px. small 15, xsmall 13 | 모든 토큰 150% 이상(WCAG 1.4.12 근거) | Display·큰 Heading 1px, 나머지 0 | Pretendard GOV, 굵기 400·700 기본(4종 이하). 제목:본문 비율 1.25~1.5배 |
| [Toss TDS Typography](https://tossmini-docs.toss.im/tds-mobile/foundation/typography/) | 일반 본문 17/25.5, 작은 본문 15/22.5, 낮은 우선순위 13/19.5 | 약 1.5배 | 문서에 없음(미확인) | 모바일 앱 기준. OS 글자 크기 설정을 따른다 |
| Daangn SEED (`daangn/seed-design` `dev` 브랜치 `packages/rootage/font-size.yaml`·`line-height.yaml`) | t4 14/19, t5 16/22 | 약 1.35~1.4 | v3 토큰 없음(미확인) | 굵기 400·500·700. 바탕 `bg.layer-basement` `#F3F4F5`, 표면 `#FFFFFF` |
| 카카오 | 공개 디자인 시스템 확인 못 함(미확인) | – | – | [카카오 브랜드 리소스](https://www.kakaocorp.com/page/detail/11571)는 서체(카카오 큰글씨·작은글씨)만 공개 |

- **`word-break: keep-all`** ([CSS Text 3](https://www.w3.org/TR/css-text-3/#word-break-property)):
  - `normal`이면 한글 음절 사이 어디서나 줄을 바꾼다. `keep-all`은 "단어" 안에서 줄바꿈을 금지한다.
  - 명세 노트는 `keep-all`을 띄어쓰기하는 한국어의 다른 흔한 방식으로 설명한다.
  - [KLREQ](https://www.w3.org/TR/klreq/) §7.1.1도 줄바꿈을 글자 단위나 어절 단위 중에서 고른다고 쓴다.
  - 지금 `body`의 `word-break: keep-all; overflow-wrap: break-word`는 유지한다.
  - 긴 URL이 grid·flex 안에서 넘치면 `overflow-wrap: anywhere`를 쓴다. `anywhere`는 min-content 계산에 줄바꿈 기회를 넣고, `break-word`는 넣지 않는다(CSS Text 3).
- **Pretendard** ([README](https://github.com/orioncactus/pretendard/blob/main/packages/pretendard/README.md)):
  - 고정폭 숫자 `tnum`, `case`, `zero`, `ss06`(I l i 1 구분) 등을 지원한다.
  - 권장 자간 수치는 없다. 본문 크기에서 SF·Helvetica Neue에 맞춰 공간을 다듬었다고 설명한다.
  - 자간은 본문 0을 기본으로 둔다. 큰 제목(24px 이상)에만 음수 자간을 쓸지는 화면에서 확인해 정한다(미확인, 출처 없음).
  - 지금 `h1`의 `-0.02em`은 유지 후보다.
- **편집실 본문 크기**:
  - KRDS·TDS의 17px은 공공 서비스·모바일 앱 기준이고, Primer·Carbon·Atlassian은 밀도 높은 업무 화면에 14px을 쓴다.
  - 편집실은 데스크톱 업무 도구이면서 한국어 문장(글 본문·회의록)을 많이 읽는다. 그래서 지금의 15px을 유지하고 줄 간격을 1.6(24px)으로 둔다. 1.6은 KRDS의 150% 이상 기준을 넘는다.
  - 긴 글을 읽는 회의록 본문과 글 미리보기 캡션은 16px/1.65까지 올릴 수 있다.

## 5. 접근성: WCAG 2.2 AA 중 이번 개편과 관련된 기준

| 기준 | 요지 | 편집실에 주는 영향 | 출처 |
| --- | --- | --- | --- |
| 1.4.3 대비(최소) AA | 글자 4.5:1, 큰 글자 3:1. 비활성 컴포넌트 글자는 예외 | 보조 글자 `#52525B`. zinc-500은 hover 바탕에서 미달 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) |
| 1.4.11 비텍스트 대비 AA | 컴포넌트와 상태를 식별하는 데 필요한 시각 정보는 3:1. 비활성 컴포넌트는 예외 | 입력란 테두리 전체가 입력란을 알려 주는 지표면 3:1이 필요하다(Understanding 예시). 패널 경계는 장식이라 해당하지 않는다. 체크박스·라디오 테두리, 포커스 링도 3:1 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) |
| 1.4.1 색 사용 A | 색을 유일한 시각 수단으로 쓰지 않는다 | 상태 배지 아이콘+글자, 탭 선택은 밑줄·굵기로도 표시, 「미확정」 태그에 아이콘 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) |
| 2.4.7 포커스 표시 AA | 키보드 포커스 표시가 보인다 | 지금 `:focus-visible` 2px `#4285F4`(흰 바탕 3.56:1, `#F7F7F8` 3.33:1, `#F4F4F5` 3.24:1)는 3:1을 넘으므로 유지 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html) |
| 2.4.11 포커스 가려짐 방지(최소) AA | 포커스된 요소가 작성자 콘텐츠에 완전히 가려지지 않는다. 외형 기준이 아니다(외형은 AAA 2.4.13) | sticky 저장 바·모바일 결정 바·sticky 헤더에 `scroll-padding-top/bottom`(기법 C43) | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) |
| 2.5.8 목표 크기(최소) AA | 24×24 CSS px. 지름 24px 원이 겹치지 않으면 간격 예외, 같은 기능의 다른 컨트롤, 문장 속 링크 등 예외 | 체크박스·「빼기」 같은 작은 버튼(지금 D-값 칩)은 24px 이상이거나 간격을 확보 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) |
| 1.3.1 정보와 관계 A, 3.3.2 레이블 또는 지시 A | 구조를 프로그램으로 알 수 있게 하고, 입력에 레이블을 준다 | 라디오 묶음(발행 방식, 행사 색)에 `fieldset`/`legend`(기법 [H71](https://www.w3.org/WAI/WCAG22/Techniques/html/H71)). 「미확정」 태그는 라벨과 `aria-describedby`로 연결 | [1.3.1](https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html), [3.3.2](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html) |
| 3.2.2 입력 시 A | 컴포넌트 값 변경만으로 맥락이 바뀌지 않는다(미리 알린 경우 제외) | select로 탭·화면을 바꾸지 않는다. 즉시 반영하는 동작은 버튼으로 둔다 | [Understanding](https://www.w3.org/WAI/WCAG22/Understanding/on-input.html) |

**WAI-ARIA APG Tabs** ([pattern](https://www.w3.org/WAI/ARIA/apg/patterns/tabs/)):
- 키보드:
  - Tab으로 들어오면 활성 탭에 포커스가 간다. 다음 Tab은 tabpanel로 간다.
  - ←/→로 탭을 이동하고, 끝에서는 반대쪽 끝으로 돌아간다. Home/End는 선택 사항이다.
- 활성화 방식:
  - 패널을 지연 없이 보일 수 있으면 포커스만으로 활성화하는 방식(자동)을 권한다.
  - 패널을 불러오는 데 지연이 있으면 Space/Enter로 활성화하는 방식(수동)을 쓴다.
- role과 속성:
  - `tablist`에는 이름을 준다.
  - `tab`에는 `aria-controls`와 `aria-selected`를 준다.
  - `tabpanel`에는 `aria-labelledby`를 준다.
  - 패널 안에 포커스 가능한 요소가 없거나 첫 요소가 포커스 불가면 tabpanel에 `tabindex="0"`을 준다.
- Radix Tabs는 이 패턴을 구현하고, 기본값이 자동 활성화다. 행사 상세 탭의 데이터를 Firestore 구독으로 이미 받아 두면 자동, 탭을 열 때 불러오면 `activationMode="manual"`을 쓴다.
- GOV.UK는 v5.5.0에서 탭의 화살표 키 동작을 뺐다(GOV.UK Tabs). 편집실은 APG를 따른다.

## 6. 제안 토큰

### 6.1 색

`#F7F7F8` 바탕, `#FFFFFF` 패널 기준이다. 대비는 각 행의 글자·선 색과 바탕 사이의 값이다.

| 토큰(제안 이름) | 값 | 용도 | 흰 패널 대비 | `#F7F7F8` 대비 | `#F4F4F5`(hover) 대비 | 판정 |
| --- | --- | --- | --- | --- | --- | --- |
| `canvas` | `#F7F7F8` | 앱 바탕 | 1.07 | – | – | 장식 |
| `surface` | `#FFFFFF` | 패널, 입력란 안 | – | 1.07 | – | 장식 |
| `surface-hover` | `#F4F4F5` | 행·메뉴 hover, 선택된 탭 바탕 | 1.10 | – | – | 장식 |
| `line` | `#E4E4E7` | 패널 테두리, 행 구분선 | 1.27 | 1.19 | 1.15 | 장식에만 쓴다. 컨트롤 테두리 금지 |
| `control` | `#8A8A93` | 입력·체크박스·라디오·select 테두리 | 3.42 | 3.20 | 3.11 | 1.4.11 통과 |
| `ink` | `#18181B` | 본문·제목 | 17.72 | 16.55 | 16.12 | 통과 |
| `muted` | `#52525B` | 도움말·보조 글자·메타 | 7.73 | 7.22 | 7.03 | 통과 |
| (쓰지 않음) zinc-500 | `#71717A` | – | 4.83 | 4.51 | 4.40 | hover 바탕에서 미달 |
| (쓰지 않음) zinc-400 | `#A1A1AA` | placeholder 후보였으나 제외 | 2.56 | 2.39 | 2.33 | 미달 |
| `focus` | `#4285F4` (현행) | 포커스 링 2px | 3.56 | 3.33 | 3.24 | 통과(3:1) |
| `danger` | `#A4231A` (현행 `error`) | 오류, 삭제 | 7.41 | 6.92 | 6.74 | 통과 |
| `primary` 버튼 | 바탕 `#18181B` / 글자 `#FFFFFF` | 주요 동작 | 버튼 글자 17.72 | – | – | 통과 |

- 지금 「교정지」 토큰 `muted` `#5D5950`(`#F7F7F8` 위 6.52)과 `border` `#8C877C`(3.34)도 회색 바탕에서 기준을 넘는다. 색조만 중립 회색으로 바꾸면 된다.
- 참고 시스템 값(직접 계산한 대비):
  - Primer: `bgColor-muted` `#F6F8FA` 위 `fgColor-muted` `#59636E`는 5.74:1이다. `borderColor-default` `#D1D9E0`은 흰 바탕 1.43:1이다.
  - Polaris: `color-bg` `#F1F1F1` 위 `color-text-secondary` `#616161`은 5.48:1이다. `color-border` `#E3E3E3`은 1.14:1이다.
  - 두 시스템 모두 기본 테두리는 장식 수준(1.1~1.5:1)이다. 입력란을 3:1로 식별하려면 테두리를 따로 둬야 한다는 점은 같다. 이 시스템들이 입력란 테두리에 별도 토큰을 쓰는지는 이번에 확인하지 않았다(미확인).
- 출처: `@primer/primitives@11.10.0` light theme, `@shopify/polaris-tokens@9.4.2`, `tailwindcss@4.1.17/theme.css`(zinc의 hex는 oklch에서 변환한 근삿값), [Radix Colors scale](https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale).
- Radix gray는 step 6(`#D9D9D9`)을 "subtle borders", step 7(`#CECECE`)을 "UI element border"로 정의한다. step 7도 흰 바탕 1.57:1이라 1.4.11에는 모자란다.

### 6.2 상태 배지(현행 `STATUS_STYLE`)

| 상태 | 글자색 | 흰 바탕 | `#F7F7F8` |
| --- | --- | --- | --- |
| 초안 | `#4F4B44` | 8.67 | 8.10 |
| 재확인 필요 | `#7A4A00` | 7.48 | 6.99 |
| 승인 | `#1D6436` | 7.17 | 6.70 |
| 게시 완료 | `#174EA6` | 7.85 | 7.33 |
| 반려 | `#A4231A` | 7.41 | 6.92 |
| 생성 중 | `#3F4A5A` | 8.98 | 8.39 |
| 실패 | 흰 글자 / `#A4231A` 바탕 | 7.41 | – |

모두 4.5:1을 넘는다. 회색 바탕으로 바꿔도 배지 색은 그대로 쓸 수 있다.

### 6.3 글자

| 토큰 | 크기/줄 높이 | 굵기 | 색 | 용도 |
| --- | --- | --- | --- | --- |
| `title-page` | 24/32 | 700 | `ink` | 화면 제목(행사명, 글 제목) |
| `title-section` | 18/26 | 600 | `ink` | 패널 제목, 탭 안 구역 |
| `title-sub` | 15/24 | 600 | `ink` | 패널 안 소구역(공개 정보, 운영 정보) |
| `body` | 15/24 | 400 | `ink` | 본문·입력값 |
| `body-long` | 16/26 | 400 | `ink` | 회의록 본문, 글 미리보기 캡션 |
| `label` | 14/20 | 500 | `ink` | 필드 라벨, 표 머리 |
| `help` | 13/20 | 400 | `muted` | 도움말, 메타, 글자 수 |
| `masthead` | 현행 | 현행 | – | 제호 「GDG 부산 편집실」만 Noto Serif KR |

- 단계 사이의 비율은 18/15=1.2, 24/18=1.33이다. KRDS의 제목:본문 1.25~1.5배 권고에 가깝다.
- 굵기는 400·500·600·700 네 가지로, KRDS의 "4종 이하"를 따른다.
- 숫자·날짜는 `tabular-nums`로 쓰고 별도 고정폭 글꼴은 쓰지 않는다.

### 6.4 간격·모서리·그림자

| 토큰 | 값 | 용도 |
| --- | --- | --- |
| `space-1`~`space-8` | 4, 8, 12, 16, 24, 32, 48, 64 | 4px 격자(Primer·Polaris·Radix) |
| 필드 안 라벨–입력 | 8 | |
| 필드 사이 | 16 | |
| 필드 묶음 사이 | 24 | |
| 패널 안쪽 여백 | 24(1280), 16(390) | |
| 패널·구역 사이 | 32 | |
| `radius-control` | 6px | 입력·버튼 |
| `radius-panel` | 8px | 패널·팝오버·대화상자 |
| `radius-badge` | 4px | 배지·태그 |
| 그림자 | 팝오버·메뉴·대화상자·모바일 고정 바에만 | Atlassian overlay |
| 최소 목표 크기 | 24×24, 주요 버튼 높이 36 | WCAG 2.5.8 |

## 7. 참고 화면

공식 문서에서 구조를 확인한 화면과, 직접 열어 보지 못한 화면을 나눠 적는다.

| 화면 | 참고할 점 | 확인 수준 |
| --- | --- | --- |
| Primer PageLayout 예시 | Content + sticky Pane, 좁은 화면에서 한 열 | 문서 확인 |
| Primer Delete 패턴 | 설정 맨 아래 danger zone, 영향에 비례한 확인 | 문서 확인 |
| Shopify 관리자 상세 화면(details template) | 섹션 머리에 섹션 동작, 변경 시 나타나는 Save Bar, 삭제는 secondary action과 모달 확인 | 문서 확인 |
| Shopify 시각 편집기 레이아웃 | 편집과 실시간 미리보기 두 열 | 문서 확인 |
| GitHub 댓글 편집기 Write/Preview | 좁은 공간에서 편집·미리보기 전환 | 사용자 문서만 확인, 좁은 화면 동작 미확인 |
| Linear 이슈 화면 | 본문 + 오른쪽 속성 패널, 줄인 구분선과 중립색 | 디자인 글만 확인, 화면 수치 미확인 |
| GitHub 저장소 설정 | 왼쪽 메뉴 + 하위 화면, Danger zone | 저장 방식 미확인 |
| Vercel 프로젝트 설정(Geist) | 섹션별 저장 여부 | 미확인(로그인 필요, Geist 문서에 색 hex 없음) |

## 8. 확인하지 못한 항목

1. Linear와 Vercel의 실제 화면 수치(색 hex, 글자 크기)는 공개 문서로 확인하지 못했다. Geist 색 문서에는 용도만 있고 hex 값이 없다.
2. GitHub·Vercel 설정 화면이 섹션마다 저장 버튼을 두는지는 문서가 없어 확인하지 못했다.
3. 승인·반려 같은 결정 동작의 위치를 다룬 공식 지침은 찾지 못했다. §1.2는 "primary 하나", "danger는 파괴 동작에만" 원칙에서 유추했다.
4. 필드별 상태 표시(「공개 확정」)를 다룬 직접 지침은 찾지 못했다. §1.1·§3.6은 Carbon 필수/선택 표시 원칙에서 유추했다.
5. Primer NavList·TabNav 안내 페이지, Atlassian Forms pattern, Polaris(구 polaris.shopify.com) Tabs·Card·Layout 문서는 열리지 않거나 shopify.dev로 옮겨져 확인하지 못했다.
6. Toss TDS와 SEED v3의 자간 값, 카카오 공식 디자인 시스템은 확인하지 못했다.
7. Primer·Polaris가 입력란 테두리에 기본 선과 다른 토큰을 쓰는지는 확인하지 못했다.
8. placeholder 글자가 1.4.3 대상인지는 이번 조사에서 확인하지 않았다. 제안은 placeholder에 예시 값을 넣지 않고 도움말로 옮기는 쪽이다.
9. 제안 토큰은 계산과 문서 근거만으로 정했다. 실제 화면에 적용한 시안 확인은 하지 않았다.
