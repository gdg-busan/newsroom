import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, type Post, STATUS_LABELS } from '@/entities/post';

const repo = vi.hoisted(() => ({ push: null as null | ((p: Post[]) => void) }));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: (_f: unknown, onData: (p: Post[]) => void) => {
    repo.push = onData;
    return () => {};
  },
}));
vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { getIdToken: async () => 'tok' } }),
}));

import { StagePosts } from './stage-posts';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function setup(posts: Post[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <StagePosts event={makeEvent()} />
    </QueryClientProvider>,
  );
  await screen.findByText('불러오는 중입니다.');
  act(() => repo.push?.(posts));
  await screen.findAllByRole('heading', { level: 3 });
}

test('단계마다 제목과 상태, 초안 버튼, 메모 입력이 있다', async () => {
  await setup([makePost({ stage: 'review', status: 'draft' })]);
  expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(5);
  expect(screen.getByText(STATUS_LABELS.draft)).toBeTruthy();
  expect(screen.getByRole('button', { name: '후기 초안 만들기' })).toBeTruthy();
  expect(screen.getByLabelText('후기 운영진 메모(선택)')).toBeTruthy();
});

test('만드는 중이면 상태 안내를 읽어 주고 버튼을 막는다', async () => {
  await setup([
    makePost({
      stage: 'review',
      status: 'generating',
      generationStartedAt: new Date().toISOString(),
    }),
  ]);
  expect(screen.getByText('후기 글을 만드는 중입니다')).toBeTruthy();
  expect(screen.getByRole('button', { name: '후기 초안 만들기' }).hasAttribute('disabled')).toBe(
    true,
  );
});

test('실패하면 사유를 알린다', async () => {
  await setup([makePost({ stage: 'review', status: 'failed', error: '사용 한도에 도달했습니다' })]);
  expect(screen.getByRole('alert').textContent).toContain('사용 한도에 도달했습니다');
});

test('버튼을 누르면 API에 단계와 메모를 보낸다', async () => {
  const fetchMock = vi.fn().mockResolvedValue(Response.json({ postId: 'p9' }, { status: 202 }));
  vi.stubGlobal('fetch', fetchMock);
  await setup([]);
  const memo = screen.getByLabelText('후기 운영진 메모(선택)');
  await userEvent.type(memo, '메모');
  await userEvent.click(screen.getByRole('button', { name: '후기 초안 만들기' }));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('/api/posts/generate');
  expect(init.headers.authorization).toBe('Bearer tok');
  expect(JSON.parse(init.body)).toEqual({ eventId: 'e1', stage: 'review', operatorMemo: '메모' });
});

test('35분 넘게 멈춘 작업은 안내하고 버튼을 다시 연다', async () => {
  const old = new Date(Date.now() - 40 * 60_000).toISOString();
  await setup([makePost({ stage: 'review', status: 'generating', generationStartedAt: old })]);
  expect(screen.getByText('작업이 멈춘 것 같습니다. 다시 만들 수 있습니다')).toBeTruthy();
  expect(screen.getByRole('button', { name: '후기 초안 만들기' }).hasAttribute('disabled')).toBe(
    false,
  );
});
