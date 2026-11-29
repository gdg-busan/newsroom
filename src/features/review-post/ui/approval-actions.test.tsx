import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { ApprovalActions, hasApprovalActions } from './approval-actions';
import { PostChecks } from './post-checks';

afterEach(cleanup);

test('검사 문제가 있으면 승인 버튼은 aria-disabled이고 문제 목록에 연결된다', async () => {
  const onAction = vi.fn();
  const post = makePost({ issues: ['날짜 「12/5」가 확정 날짜에 없습니다'] });
  render(
    <>
      <PostChecks issues={post.issues} />
      <ApprovalActions post={post} onAction={onAction} />
    </>,
  );
  const approve = screen.getByRole('button', { name: '승인' });
  expect(approve).toHaveAttribute('aria-disabled', 'true');
  const list = document.getElementById(approve.getAttribute('aria-describedby') ?? '');
  expect(list).toHaveTextContent('날짜 「12/5」');
  await userEvent.setup().click(approve);
  expect(onAction).not.toHaveBeenCalled();
});

test('예약 일시를 고르고 승인하면 서울 시각과 발행 방식을 넘긴다', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn().mockResolvedValue(undefined);
  render(<ApprovalActions post={makePost()} onAction={onAction} />);
  await user.type(screen.getByLabelText('예약 일시'), '2026-12-03T12:00');
  await user.click(screen.getByRole('button', { name: '승인' }));
  expect(onAction).toHaveBeenCalledWith({
    type: 'approve',
    scheduledAt: '2026-12-03T12:00:00+09:00',
    publishMode: 'manual',
  });
});

test('예약 일시가 없으면 승인하지 않고 알린다', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn();
  render(<ApprovalActions post={makePost()} onAction={onAction} />);
  await user.click(screen.getByRole('button', { name: '승인' }));
  expect(onAction).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('예약 일시를 입력해 주세요');
  // 좁은 화면의 아래 고정 바에 가리지 않게 입력으로 옮겨 화면에 보이게 한다.
  expect(screen.getByLabelText('예약 일시')).toHaveFocus();
});

test('자동 발행은 Meta 연결 전까지 고를 수 없고 이유를 연결한다', () => {
  render(<ApprovalActions post={makePost()} onAction={vi.fn()} />);
  const auto = screen.getByRole('radio', { name: '자동 발행' });
  expect(auto).toBeDisabled();
  expect(auto).toHaveAccessibleDescription('Meta 연결이 아직 없습니다. 개발 담당에게 알려 주세요');
  expect(screen.getByRole('radio', { name: '직접 올리기' })).toBeChecked();
});

test('승인한 글은 승인 취소와 반려를 보이고 승인은 숨긴다', () => {
  render(<ApprovalActions post={makePost({ status: 'approved' })} onAction={vi.fn()} />);
  expect(screen.getByRole('button', { name: '승인 취소' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: '승인' })).not.toBeInTheDocument();
});

test('「반려」는 일반(outline) 버튼이고 「다시 만들기」는 없다', () => {
  render(<ApprovalActions post={makePost()} onAction={vi.fn()} />);
  expect(screen.getByRole('button', { name: '반려' })).toHaveAttribute('data-variant', 'outline');
  expect(screen.queryByRole('button', { name: /다시 만들기/ })).toBeNull();
});

test('actionsClassName은 승인·반려 버튼 줄에 붙는다', () => {
  render(<ApprovalActions post={makePost()} onAction={vi.fn()} actionsClassName="bar" />);
  expect(screen.getByRole('button', { name: '승인' }).parentElement).toHaveClass('bar');
});

test('누를 버튼이 없으면 버튼 줄을 그리지 않는다', () => {
  const { container } = render(
    <ApprovalActions
      post={makePost({ status: 'rejected' })}
      onAction={vi.fn()}
      actionsClassName="bar"
    />,
  );
  expect(container.querySelector('.bar')).toBeNull();
});

test('두 플랫폼이 연결되면 자동 발행을 골라 승인할 수 있다', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn().mockResolvedValue(undefined);
  render(<ApprovalActions post={makePost()} onAction={onAction} autoPublishReady />);
  const auto = screen.getByRole('radio', { name: '자동 발행' });
  expect(auto).toBeEnabled();
  await user.click(auto);
  await user.type(screen.getByLabelText('예약 일시'), '2026-12-03T12:00');
  await user.click(screen.getByRole('button', { name: '승인' }));
  expect(onAction).toHaveBeenCalledWith(
    expect.objectContaining({ type: 'approve', publishMode: 'auto' }),
  );
});

test('예약이 없으면 「새 글」의 희망 시각을 예약 일시에 채운다', () => {
  render(
    <ApprovalActions
      post={makePost({ kind: 'notice', desiredAt: '2026-12-04T19:30:00+09:00' })}
      onAction={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('예약 일시')).toHaveValue('2026-12-04T19:30');
});

test('hasApprovalActions는 버튼 줄을 그리는 상태에서만 참이다', () => {
  expect(hasApprovalActions('draft')).toBe(true);
  expect(hasApprovalActions('approved')).toBe(true);
  expect(hasApprovalActions('failed')).toBe(true);
  expect(hasApprovalActions('rejected')).toBe(false);
  expect(hasApprovalActions('generating')).toBe(false);
  expect(hasApprovalActions('posted')).toBe(false);
});
