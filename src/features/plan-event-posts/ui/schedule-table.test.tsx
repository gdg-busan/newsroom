import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { initialSchedule, makeEvent, setRowDueDate } from '@/entities/event';
import { makePost, type Post } from '@/entities/post';
import { makeReviewPhoto } from '@/entities/review-photo';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';

const data = vi.hoisted(() => ({
  saved: [] as unknown[][],
  posts: [] as unknown[],
  photos: [] as unknown[],
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  saveSchedule: async (...args: unknown[]) => void data.saved.push(args),
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: (_f: unknown, onData: (p: unknown[]) => void) => {
    setTimeout(() => onData(data.posts));
    return () => {};
  },
}));
vi.mock('@/entities/review-photo', async (orig) => ({
  ...(await orig<typeof import('@/entities/review-photo')>()),
  subscribePhotos: (_e: string, onData: (p: unknown[]) => void) => {
    setTimeout(() => onData(data.photos));
    return () => {};
  },
}));
vi.mock('@/entities/settings', async (orig) => ({
  ...(await orig<typeof import('@/entities/settings')>()),
  subscribeSettings: (onData: (s: unknown) => void) => {
    setTimeout(() =>
      onData({ allowlist: [], bannedPhrases: [], newsDomains: [], monthlyCapUsd: 100 }),
    );
    return () => {};
  },
}));
vi.mock('@/shared/lib/date', async (orig) => ({
  ...(await orig<typeof import('@/shared/lib/date')>()),
  seoulToday: () => '2027-01-20',
}));

import { ScheduleTable } from './schedule-table';

beforeEach(() => {
  data.saved = [];
  data.posts = [];
  data.photos = [];
});
afterEach(cleanup);

const ok = { confirmed: true };
const event = makeEvent(
  {
    name: { value: '빌더 데이', ...ok },
    date: { value: '2027-01-30', ...ok },
    signupUrl: { value: 'https://example.com/a', ...ok },
  },
  { schedule: initialSchedule(DEFAULT_AUTO_SCHEDULE, true) },
);

async function setup(posts: Post[] = [], e = event) {
  data.posts = posts;
  const onCreate = vi.fn(async () => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ScheduleTable event={e} onCreate={onCreate} />
    </QueryClientProvider>,
  );
  await screen.findByRole('rowheader', { name: /광고/ });
  return onCreate;
}
const rowOf = (name: RegExp | string) =>
  screen.getByRole('rowheader', { name }).closest('tr') as HTMLElement;
const lastSaved = () => data.saved.at(-1) as [string, Record<string, unknown>];

test('지난 단계·확정 필요를 보이고, 지난 단계도 메모와 함께 새로 만든다(예약 시각 없음)', async () => {
  const onCreate = await setup();
  expect(within(rowOf('광고')).getByText('지남')).toBeInTheDocument();
  expect(within(rowOf('전날 안내')).getByText('확정 필요')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: '광고 지금 만들기' }));
  await userEvent.type(screen.getByLabelText('광고 운영진 메모(선택)'), '짧게');
  await userEvent.click(screen.getByRole('button', { name: '만들기 시작' }));
  expect(onCreate).toHaveBeenCalledWith({
    stage: 'teaser',
    day: undefined,
    postId: 'e1__teaser',
    operatorMemo: '짧게',
    onlyIfMissing: true,
  });
  expect(await screen.findByText('광고 초안을 만들기 시작했습니다')).toBeInTheDocument();
});

test('예정일이 남은 단계를 지금 만들면 예정일 게시 시각을 예약 시각으로 넘긴다', async () => {
  const onCreate = await setup();
  await userEvent.click(screen.getByRole('button', { name: '카운트다운 D-3 지금 만들기' }));
  await userEvent.click(screen.getByRole('button', { name: '만들기 시작' }));
  expect(onCreate).toHaveBeenCalledWith(
    expect.objectContaining({ day: 3, scheduledAt: '2027-01-27T10:00:00+09:00' }),
  );
});

test('승인한 글은 「다시 만들기」에서 승인 취소를 알리고 한 번 더 확인한다', async () => {
  const onCreate = await setup([
    makePost({ id: 'e1__teaser', stage: 'teaser', status: 'approved', operatorMemo: '전 메모' }),
  ]);
  expect(within(rowOf(/광고/)).getByRole('link', { name: '광고 글 보기' })).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '광고 다시 만들기' }));
  expect(screen.getByText(/승인을 취소하고 다시 만듭니다/)).toBeInTheDocument();
  expect(screen.getByLabelText('광고 운영진 메모(선택)')).toHaveValue('전 메모');
  await userEvent.click(screen.getByRole('button', { name: '광고 다시 만들기 시작' }));
  expect(onCreate).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: '정말 다시 만들기' }));
  expect(onCreate).toHaveBeenCalledWith(
    expect.not.objectContaining({ onlyIfMissing: expect.anything() }),
  );
});

test('게시한 글은 다시 만들 수 없고 이유를 보인다', async () => {
  const onCreate = await setup([makePost({ id: 'e1__teaser', stage: 'teaser', status: 'posted' })]);
  const button = screen.getByRole('button', { name: '광고 다시 만들기' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).toHaveAccessibleDescription(/다시 만들 수 없습니다/);
  await userEvent.click(button);
  expect(screen.queryByLabelText('광고 운영진 메모(선택)')).toBeNull();
  expect(onCreate).not.toHaveBeenCalled();
});

test('카운트다운 D-값을 끄고, 더하고, 뺀다', async () => {
  await setup();
  await userEvent.click(screen.getByRole('checkbox', { name: '카운트다운 D-3 켜기' }));
  expect(lastSaved()[1].countdown).toMatchObject({ off: [3] });
  await userEvent.type(screen.getByLabelText('더할 D-값'), '14');
  await userEvent.click(screen.getByRole('button', { name: 'D-값 더하기' }));
  expect(lastSaved()[1].countdown).toMatchObject({ days: [7, 3, 14] });
  await userEvent.click(screen.getByRole('button', { name: '카운트다운 D-7 빼기' }));
  expect(lastSaved()[1].countdown).toMatchObject({ days: [3] });
  await userEvent.type(screen.getByLabelText('더할 D-값'), '{selectall}61');
  await userEvent.click(screen.getByRole('button', { name: 'D-값 더하기' }));
  expect(await screen.findByText(/1~60 사이의 정수/)).toBeInTheDocument();
});

test('직접 바꾼 예정일은 자동 계산으로 되돌릴 수 있다', async () => {
  const custom = setRowDueDate(event, DEFAULT_AUTO_SCHEDULE, { stage: 'teaser' }, '2027-01-02');
  await setup([], { ...event, schedule: custom ?? undefined });
  await userEvent.click(screen.getByRole('button', { name: '광고 예정일 자동 계산으로 되돌리기' }));
  expect(lastSaved()[1].teaser).toMatchObject({ custom: false, dueDate: null });
});

test('앨범 링크가 있는데 고른 사진이 없으면 회고를 확정 필요로 보인다', async () => {
  const withAlbum = {
    ...event,
    retro: '회고',
    review: { albumUrl: 'https://photos.example.com/a', sheetUrl: '', photoCardSizes: [] },
  };
  data.photos = [makeReviewPhoto()];
  await setup([], withAlbum);
  expect(within(rowOf('회고')).getByText('확정 필요')).toBeInTheDocument();
  cleanup();
  data.photos = [makeReviewPhoto({ selectedOrder: 1 })];
  await setup([], withAlbum);
  expect(within(rowOf('회고')).getByText('예정')).toBeInTheDocument();
});
