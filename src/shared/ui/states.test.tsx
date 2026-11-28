import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { SKELETON_DELAY_MS, Skeleton } from './skeleton';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('Skeleton은 status로 읽히고 막대는 0.3초 뒤에 나타난다', () => {
  vi.useFakeTimers();
  const { container } = render(<Skeleton lines={4} />);
  expect(screen.getByRole('status')).toHaveTextContent('불러오는 중입니다');
  expect(container.querySelectorAll('[aria-hidden] > div')).toHaveLength(0);
  act(() => vi.advanceTimersByTime(SKELETON_DELAY_MS));
  expect(container.querySelectorAll('[aria-hidden] > div')).toHaveLength(4);
});

test('EmptyState는 제목·설명·행동을 status로 보인다', () => {
  render(
    <EmptyState
      title="글이 없습니다"
      description="새 글을 만드세요"
      action={<a href="/x">새 글</a>}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('글이 없습니다');
  expect(screen.getByRole('link', { name: '새 글' })).toBeInTheDocument();
});

test('ErrorState는 alert이고 「다시 시도」가 onRetry를 부른다', async () => {
  const onRetry = vi.fn();
  render(<ErrorState title="불러오지 못했습니다" onRetry={onRetry} />);
  expect(screen.getByRole('alert')).toHaveTextContent('불러오지 못했습니다');
  await userEvent.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(onRetry).toHaveBeenCalledOnce();
});

test('ErrorState는 onRetry가 없으면 단추가 없다', () => {
  render(<ErrorState title="실패" />);
  expect(screen.queryByRole('button')).toBeNull();
});
