## Development workflow

이 지침은 Claude Code와 Codex가 똑같이 따른다. 도구별 실행 방법은 개발 방식 문서의 「Claude Code와 Codex」에 있다.

기능 추가·동작 변경·버그 수정을 시작하기 전에 [개발 방식](docs/agents/development.md)을 읽는다. 설계 명세 승인 → 구현 계획 Task → Task별 구현·독립 검토 순서, 변경 시 함께 고칠 문서, 브랜치·커밋·검증 규칙, 구현하며 정한 규칙이 있다.

작업 중 다음 작업에도 적용할 교훈(검토 지적, 장애, 외부 서비스 확인, 사용자 정정)이 나오면 그 작업 안에서 `docs/agents/development.md`의 「구현하며 정한 규칙」에 근거와 함께 더한다. 절차가 바뀌면 이 파일과 그 문서를 함께 고친다.

## Agent skills

### Issue tracker

개발 이슈는 `gdg-busan/newsroom`의 GitHub Issues에서 관리한다. [이슈 작성 기준](docs/agents/issue-tracker.md)을 따른다.

### Triage labels

[분류 라벨](docs/agents/triage-labels.md)로 개발 이슈의 다음 작업을 표시한다.

### Domain docs

저장소 전체에서 하나의 도메인 용어집을 쓴다. [도메인 문서](docs/agents/domain.md)에 설계 명세, 구현 계획, 용어집과 결정 기록의 위치가 있다.
