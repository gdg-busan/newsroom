import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, type Post, stagePostId } from '@/entities/post';

const data = vi.hoisted(() => ({ posts: [] as unknown[] }));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: (_f: unknown, onData: (p: unknown[]) => void) => {
    setTimeout(() => onData(data.posts));
    return () => {};
  },
}));

import { ReviewPostAction } from './review-post-action';

afterEach(cleanup);

const event = makeEvent();
const reviewId = stagePostId(event.id, 'review');

async function setup(posts: Post[] = []) {
  data.posts = posts;
  const onCreate = vi.fn(async () => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReviewPostAction event={event} onCreate={onCreate} />
    </QueryClientProvider>,
  );
  return { onCreate, button: await screen.findByRole('button', { name: '후기 글 만들기' }) };
}

test('후기 글이 없으면 바로 만들기를 요청한다', async () => {
  const { onCreate, button } = await setup();
  await userEvent.click(button);
  expect(onCreate).toHaveBeenCalledWith(
    expect.objectContaining({ stage: 'review', postId: reviewId, onlyIfMissing: true }),
  );
  expect(await screen.findByText('회고 초안을 만들기 시작했습니다')).toBeTruthy();
});

test('게시 전 후기 글이 있으면 「다시 만들기」를 한 번 더 확인한다', async () => {
  const post = makePost({ id: reviewId, stage: 'review', status: 'draft', operatorMemo: '메모' });
  const { onCreate, button } = await setup([post]);
  await userEvent.click(button);
  expect(onCreate).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: '정말 다시 만들기' }));
  expect(onCreate).toHaveBeenCalledWith({
    stage: 'review',
    postId: reviewId,
    operatorMemo: '메모',
  });
});

test('게시한 후기 글이면 막고 이유를 보인다', async () => {
  const post = makePost({ id: reviewId, stage: 'review', status: 'posted' });
  const { onCreate, button } = await setup([post]);
  expect(button.getAttribute('aria-disabled')).toBe('true');
  expect(screen.getByText('게시한 글은 다시 만들 수 없습니다')).toBeTruthy();
  await userEvent.click(button);
  expect(screen.queryByRole('button', { name: '정말 다시 만들기' })).toBeNull();
  expect(onCreate).not.toHaveBeenCalled();
});
