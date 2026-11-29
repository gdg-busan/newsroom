import { cleanup, render as rtlRender, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { AutoScheduleForm } from './auto-schedule-form';

afterEach(cleanup);

/** 폼은 저장 버튼 없이 저장 바에 등록한다. */
const render = (ui: React.ReactElement) =>
  rtlRender(
    <SaveGroup>
      {ui}
      <SaveBar />
    </SaveGroup>,
  );

test('기본값을 일상어로 보인다', () => {
  render(<AutoScheduleForm value={DEFAULT_AUTO_SCHEDULE} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 3, name: '자동 일정' })).toBeInTheDocument();
  expect(screen.getByLabelText('광고 일수')).toHaveValue(21);
  expect(
    within(screen.getByRole('group', { name: '광고' })).getByText('일 전'),
  ).toBeInTheDocument();
  expect(
    within(screen.getByRole('group', { name: '마감 리마인드' })).getByText('신청 마감'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('회고 일수')).toHaveValue(2);
  expect(
    within(screen.getByRole('group', { name: '회고' })).getByText('일 뒤'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('카운트다운 D-값')).toHaveValue('7, 3');
  expect(screen.getByRole('checkbox', { name: '발표자 모집' })).not.toBeChecked();
  expect(screen.getByLabelText('게시 시각')).toHaveValue('10:00');
});

test('바꾼 항목만 부호를 붙여 저장한다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<AutoScheduleForm value={DEFAULT_AUTO_SCHEDULE} onSave={onSave} />);
  const days = screen.getByLabelText('광고 일수');
  await user.clear(days);
  await user.type(days, '30');
  await user.click(screen.getByRole('checkbox', { name: '발표자 모집' }));
  const review = screen.getByLabelText('회고 일수');
  await user.clear(review);
  await user.type(review, '3');
  await user.click(screen.getByRole('button', { name: '저장' }));
  // 바꾼 항목만 넘긴다. 건드리지 않은 항목은 나중에 기본값이 바뀌면 따라간다.
  expect(onSave).toHaveBeenCalledWith({
    teaser: { enabled: true, offsetDays: -30 },
    speakerCall: { enabled: true, offsetDays: -28 },
    review: { enabled: true, offsetDays: 3 },
  });
});

test('범위 밖 일수와 잘못된 D-값, 시각은 저장하지 않는다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn();
  render(<AutoScheduleForm value={DEFAULT_AUTO_SCHEDULE} onSave={onSave} />);
  const days = screen.getByLabelText('광고 일수');
  await user.clear(days);
  await user.type(days, '0');
  const cd = screen.getByLabelText('카운트다운 D-값');
  await user.clear(cd);
  await user.type(cd, '7, a');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).not.toHaveBeenCalled();
  expect(days).toHaveAttribute('aria-invalid', 'true');
  expect(cd).toHaveAttribute('aria-invalid', 'true');
  expect(
    screen
      .getAllByRole('alert')
      .map((a) => a.textContent)
      .join(' '),
  ).toContain('1일부터 90일까지');
});

test('기본값으로 되돌린 항목은 저장하지 않는다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  const stored = { ...DEFAULT_AUTO_SCHEDULE, teaser: { enabled: true, offsetDays: -30 } };
  render(<AutoScheduleForm value={stored} onSave={onSave} />);
  const days = screen.getByLabelText('광고 일수');
  await user.clear(days);
  await user.type(days, '21');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith({});
});

test('틀린 칸이 있으면 저장하지 않고 첫 틀린 칸으로 포커스한다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn();
  render(<AutoScheduleForm value={DEFAULT_AUTO_SCHEDULE} onSave={onSave} />);
  await user.clear(screen.getByLabelText('카운트다운 D-값'));
  await user.clear(screen.getByLabelText('회고 일수'));
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('입력한 값을 확인해 주세요.')).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.getByLabelText('회고 일수')).toHaveFocus();
});
