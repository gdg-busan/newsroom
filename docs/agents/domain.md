# 도메인 문서

[편집실 설계 명세](../superpowers/specs/2026-11-28-newsroom-design.md)에서 문서 상태와 해당 기능의 요구사항을 확인한다. §7은 행사, 공개 정보, 운영 정보, 회의, 할 일, 게시글, 소식, 문체 샘플을 정의한다. 앱에서 말하는 ‘할 일’은 회의에서 나온 작업이다.

[MVP 구현 계획](../superpowers/plans/2026-11-28-newsroom-mvp.md)의 ‘Global Constraints’에서 공통 제약을, ‘Review Focus’와 각 Task에서 검증 항목을 확인한다. 명세와 계획이 다르면 관련 절과 Task를 함께 제시한다. 구현 여부는 코드와 실행 결과에서 확인한다.

코드를 조사하기 전에 루트의 `CONTEXT.md`와 `docs/adr/`에서 관련 용어와 결정 기록을 읽는다. 파일이 없으면 명세의 용어로 작업을 진행한다. 새 용어나 결정이 확정되면 `CONTEXT.md`(용어)와 `docs/adr/`(결정)에 기록한다. Claude Code에서는 `/domain-modeling`을 쓸 수 있다.

이슈 제목, 설계 제안, 가설, 테스트 이름에는 용어집의 표현을 쓴다. 제안이 기존 ADR과 충돌하면 해당 ADR 번호와 재검토할 이유를 밝힌다.
