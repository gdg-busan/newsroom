import { cleanup, render as rtlRender, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { CapForm } from './cap-form';

afterEach(cleanup);

/** 저장 바도 실패를 알리므로 알림 영역 글자를 모아 본다. */
const alertText = async () =>
  (await screen.findAllByRole('alert')).map((a) => a.textContent).join(' ');

/** 폼은 저장 버튼 없이 저장 바에 등록한다. */
const render = (ui: React.ReactElement) =>
  rtlRender(
    <SaveGroup>
      {ui}
      <SaveBar />
    </SaveGroup>,
  );

const byKind = { extract: 1.5, eventPost: 2, news: 0, revise: 0.25, survey: 0.5 };

test('이번 달 금액과 작업 종류별 합계를 표로 보인다', () => {
  render(<CapForm capUsd={100} spentUsd={3.75} byKind={byKind} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 3, name: 'Claude 사용량' })).toBeInTheDocument();
  const row = screen.getByRole('row', { name: /행사 글/ });
  expect(within(row).getByText('$2.00')).toBeInTheDocument();
  expect(screen.getByText('$3.75')).toBeInTheDocument();
});

test('0 이하 한도는 저장하지 않고 알리며, 올바른 값은 숫자로 넘긴다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<CapForm capUsd={100} spentUsd={0} byKind={byKind} onSave={onSave} />);
  const input = screen.getByLabelText('월 한도(USD)');
  await user.clear(input);
  await user.type(input, '0');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).not.toHaveBeenCalled();
  expect(await alertText()).toContain('0보다 큰');
  await user.clear(input);
  await user.type(input, '50');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith(50);
});

test('힌트를 보이고, 1000 초과는 거부하며, 이번 달 사용액보다 낮으면 경고한다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn();
  render(<CapForm capUsd={100} spentUsd={30} byKind={byKind} onSave={onSave} />);
  expect(screen.getByText(/한도의 80%를 넘으면 기술 소식 생성이 멈춥니다/)).toBeInTheDocument();
  const input = screen.getByLabelText('월 한도(USD)');
  await user.clear(input);
  await user.type(input, '1001');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).not.toHaveBeenCalled();
  expect(await alertText()).toContain('1000');
  await user.clear(input);
  await user.type(input, '20');
  // 저장 바도 상태 영역을 늘 두므로 글자로 찾는다.
  expect(screen.getByText(/이번 달 사용 금액\(\$30\.00\)보다 낮습니다/)).toHaveAttribute(
    'role',
    'status',
  );
});

test('저장 후 다시 고치면 「저장했습니다」가 사라진다', async () => {
  const user = userEvent.setup();
  render(
    <CapForm
      capUsd={100}
      spentUsd={0}
      byKind={byKind}
      onSave={vi.fn().mockResolvedValue(undefined)}
    />,
  );
  const input = screen.getByLabelText('월 한도(USD)');
  await user.clear(input);
  await user.type(input, '50');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('저장했습니다')).toBeInTheDocument();
  await user.type(input, '1');
  expect(screen.queryByText('저장했습니다')).not.toBeInTheDocument();
});
