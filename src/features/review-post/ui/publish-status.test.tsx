import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { META_ALREADY_PUBLISHED_MESSAGE, META_STALE_PUBLISHED_MESSAGE } from '@/shared/lib/meta';
import { PublishStatus } from './publish-status';

afterEach(cleanup);

const ig = {
  state: 'published',
  containerId: 'c',
  mediaId: 'm',
  permalink: 'https://www.instagram.com/p/abc/',
  error: null,
  attemptedAt: null,
  stale: false,
} as const;

test('채널별 상태와 링크·실패 사유를 보이고, 다시 시도·직접 올리기로 바꾸기를 넘긴다', async () => {
  const user = userEvent.setup();
  const onAction = vi.fn().mockResolvedValue(undefined);
  const post = makePost({
    status: 'failed',
    publishMode: 'auto',
    publish: {
      instagram: ig,
      threads: { ...ig, state: 'failed', permalink: null, error: '하루 게시 한도를 넘었습니다' },
      lockedUntil: null,
      lockedBy: null,
    },
  });
  render(<PublishStatus post={post} onAction={onAction} />);
  const items = screen.getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('인스타그램게시 완료');
  expect(within(items[0]).getByRole('link', { name: '인스타그램 게시물' })).toHaveAttribute(
    'href',
    ig.permalink,
  );
  expect(items[1]).toHaveTextContent('스레드실패');
  expect(items[1]).toHaveTextContent('하루 게시 한도를 넘었습니다');
  await user.click(screen.getByRole('button', { name: '다시 시도' }));
  expect(onAction).toHaveBeenCalledWith({ type: 'retryPublish' });
  await user.click(screen.getByRole('button', { name: '직접 올리기로 바꾸기' }));
  expect(onAction).toHaveBeenCalledWith({ type: 'switchToManual' });
});

test('작업이 잡고 있으면 게시 중, 시작 전이면 대기로 보이고 다시 시도는 없다', () => {
  const now = new Date('2026-12-03T03:00:00Z');
  const { rerender } = render(
    <PublishStatus
      post={makePost({ status: 'approved', publishMode: 'auto' })}
      onAction={vi.fn()}
      now={now}
    />,
  );
  expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
    '인스타그램대기',
    '스레드대기',
  ]);
  expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
  rerender(
    <PublishStatus
      post={makePost({
        status: 'approved',
        publishMode: 'auto',
        publish: {
          instagram: null,
          threads: null,
          lockedUntil: '2026-12-03T03:05:00Z',
          lockedBy: 'run-a',
        },
      })}
      onAction={vi.fn()}
      now={now}
    />,
  );
  expect(screen.getAllByRole('listitem')[0]).toHaveTextContent('게시 중');
});

test('게시 중(잠금 중이거나 컨테이너 단계)에는 직접 올리기로 바꿀 수 없고 이유를 보인다', () => {
  const now = new Date('2026-12-03T03:00:00Z');
  for (const publish of [
    { instagram: null, threads: null, lockedUntil: '2026-12-03T03:20:00Z', lockedBy: 'run-a' },
    {
      instagram: { ...ig, state: 'container', mediaId: null, permalink: null },
      threads: null,
      lockedUntil: null,
      lockedBy: null,
    },
  ] as const) {
    render(
      <PublishStatus
        post={makePost({ status: 'approved', publishMode: 'auto', publish })}
        onAction={vi.fn()}
        now={now}
      />,
    );
    expect(screen.queryByRole('button', { name: '직접 올리기로 바꾸기' })).not.toBeInTheDocument();
    expect(screen.getByText(/게시하는 중에는 직접 올리기로 바꿀 수 없습니다/)).toBeInTheDocument();
    cleanup();
  }
});

test('올라갔지만 주소를 모르는 채널이 있으면 다시 시도 대신 직접 올리기로 바꾸게 한다', () => {
  for (const error of [META_ALREADY_PUBLISHED_MESSAGE, META_STALE_PUBLISHED_MESSAGE]) {
    const post = makePost({
      status: 'failed',
      publishMode: 'auto',
      publish: {
        instagram: {
          ...ig,
          state: 'failed',
          mediaId: null,
          permalink: null,
          error,
        },
        threads: ig,
        lockedUntil: null,
        lockedBy: null,
      },
    });
    render(<PublishStatus post={post} onAction={vi.fn()} />);
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '직접 올리기로 바꾸기' })).toBeInTheDocument();
    cleanup();
  }
});
