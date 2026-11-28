# 이슈 트래커

개발 이슈는 `gdg-busan/newsroom`의 GitHub Issues에서 관리한다. 저장소 안에서 `gh`를 사용한다.

- 관련 티켓은 `gh issue view <번호> --json title,body,labels,comments`로 읽는다. 열린 이슈는 `gh issue list --state open`으로 찾고 필요하면 `--label`로 좁힌다.
- 이슈 발행에는 `gh issue create --title "<제목>" --body-file <파일>`, 댓글에는 `gh issue comment`, 라벨 변경에는 `gh issue edit`, 종료에는 `gh issue close`를 쓴다.
- 기존 설계에서 티켓을 만들 때는 [설계 명세](../superpowers/specs/2026-11-28-newsroom-design.md)의 관련 절과 [구현 계획](../superpowers/plans/2026-11-28-newsroom-mvp.md)의 Task를 연결한다. 계획 끝의 ‘Spec 대응표’로 관련 작업을 찾고, 티켓에는 해당 작업의 완료 조건과 검증 방법을 적는다.
- 공개 이슈·댓글·테스트 예시에는 가상 데이터를 쓴다. 실제 회의 원문, 예산, 연락처, 계정 정보와 비밀값은 싣지 않는다(명세 §5·§9).
- MVP 게시 흐름은 직접 올리기(게시 URL 기록)와 Meta API 자동 발행을 둘 다 지원한다(명세 §8.6·§12, 계획 Task 11·17).

PRs as a request surface: no.
