import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { PhotoViewer, PickedMark } from './photo-viewer';

afterEach(cleanup);

const renderViewer = (props: Partial<Parameters<typeof PhotoViewer>[0]> = {}) => {
  const handlers = {
    onOpenChange: vi.fn<(open: boolean) => void>(),
    onMove: vi.fn<(index: number) => void>(),
    onToggle: vi.fn<() => void>(),
  };
  render(
    <PhotoViewer
      open
      index={1}
      total={3}
      name="사진 2"
      picked={false}
      canPick
      {...handlers}
      {...props}
    >
      <p>사진 자리</p>
    </PhotoViewer>,
  );
  return handlers;
};

test('사진 이름을 제목으로, 위치를 「n / 전체」로 보인다', () => {
  renderViewer();
  expect(screen.getByRole('dialog', { name: '사진 2' })).toBeInTheDocument();
  expect(screen.getByText('2 / 3')).toBeInTheDocument();
});

test('「이전」·「다음」과 ←·→ 키로 넘긴다', async () => {
  const user = userEvent.setup();
  const { onMove } = renderViewer();
  await user.click(screen.getByRole('button', { name: '이전' }));
  await user.click(screen.getByRole('button', { name: '다음' }));
  await user.keyboard('{ArrowRight}');
  await user.keyboard('{ArrowLeft}');
  expect(onMove.mock.calls).toEqual([[0], [2], [2], [0]]);
});

test('처음과 끝에서는 그 방향으로 넘기지 않는다', async () => {
  const user = userEvent.setup();
  const { onMove } = renderViewer({ index: 0, total: 1 });
  expect(screen.getByRole('button', { name: '이전' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('button', { name: '다음' })).toHaveAttribute('aria-disabled', 'true');
  await user.click(screen.getByRole('button', { name: '다음' }));
  // 막힌 단추에 포커스가 남아 있어야 ←·→ 키를 계속 받는다.
  expect(screen.getByRole('button', { name: '다음' })).toHaveFocus();
  await user.keyboard('{ArrowLeft}{ArrowRight}');
  expect(onMove).not.toHaveBeenCalled();
});

test('「고르기」는 고른 상태를 aria-pressed로 보이고 누르면 onToggle을 부른다', async () => {
  const user = userEvent.setup();
  const { onToggle } = renderViewer();
  const pick = screen.getByRole('button', { name: '고르기' });
  expect(pick).toHaveAttribute('aria-pressed', 'false');
  await user.click(pick);
  expect(onToggle).toHaveBeenCalledOnce();
  cleanup();
  renderViewer({ picked: true });
  expect(screen.getByRole('button', { name: '고르기 풀기' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('더 고를 수 없으면 「고르기」가 막힌다', async () => {
  const user = userEvent.setup();
  const { onToggle } = renderViewer({ canPick: false });
  const pick = screen.getByRole('button', { name: '고르기' });
  expect(pick).toHaveAttribute('aria-disabled', 'true');
  await user.click(pick);
  expect(onToggle).not.toHaveBeenCalled();
});

test('고른 표시 배지는 번호를 보이고 보조기술에는 숨긴다', () => {
  render(<PickedMark order={3} />);
  const mark = screen.getByText('3');
  expect(mark.closest('[aria-hidden="true"]')).not.toBeNull();
});
