import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';
import { TodayBoard } from './today-board';

type Push = (onData: (d: never) => void, onError: (e: Error) => void) => () => void;
const feed = vi.hoisted(() => ({
  posts: [] as unknown[],
  byStatus: [] as unknown[],
  events: [] as unknown[],
  meetings: [] as unknown[],
  usage: [{ costUsd: 85 }] as { costUsd: number }[],
  fail: false,
}));
const push =
  (get: () => unknown[]): Push =>
  (onData, onError) => {
    // 실제 구독처럼 첫 응답은 비동기로 온다.
    if (feed.fail) setTimeout(() => onError(new Error('x')));
    else onData(get() as never);
    return () => {};
  };

vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: (_f: unknown, ...a: Parameters<Push>) => push(() => feed.posts)(...a),
  subscribePostsByStatus: (_s: unknown, ...a: Parameters<Push>) => push(() => feed.byStatus)(...a),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: (...a: Parameters<Push>) => push(() => feed.events)(...a),
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  subscribeMeetingsBetween: (_r: unknown, ...a: Parameters<Push>) =>
    push(() => feed.meetings)(...a),
}));
vi.mock('@/features/manage-settings', () => ({
  useSettings: () => ({ data: { monthlyCapUsd: 100 }, isError: false }),
  useMonthUsage: () => ({ data: feed.usage }),
  usageSummary: (logs: { costUsd: number }[]) => ({
    spentUsd: logs.reduce((s, l) => s + l.costUsd, 0),
  }),
  useMetaConnection: () => ({ data: { instagram: null, threads: null }, isError: false }),
}));

const now = new Date('2026-11-28T10:00:00+09:00');
const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
afterEach(() => {
  cleanup();
  Object.assign(feed, {
    posts: [],
    byStatus: [],
    events: [],
    meetings: [],
    usage: [{ costUsd: 85 }],
    fail: false,
  });
});

const card = (name: string) => screen.getByRole('region', { name });

test('데이터가 없으면 네 카드가 모두 빈 상태 문구를 보이고, 할 일이 있는 카드는 다음 행동을 건넨다', async () => {
  feed.usage = [];
  render(<TodayBoard now={now} />, { wrapper: wrap });
  for (const [name, empty] of [
    ['승인 대기 글', '승인을 기다리는 글이 없습니다.'],
    ['이번 주 예약·게시', '이번 주에 예약했거나 게시한 글이 없습니다.'],
    ['다가오는 행사와 회의', '앞으로 잡힌 행사와 회의가 없습니다.'],
    ['경고', '확인할 경고가 없습니다.'],
  ]) {
    expect(await within(card(name)).findByText(empty)).toBeInTheDocument();
  }
  expect(within(card('승인 대기 글')).getByRole('link', { name: '새 글' })).toHaveAttribute(
    'href',
    '/posts/new',
  );
  expect(within(card('이번 주 예약·게시')).getByRole('link', { name: '달력 보기' })).toBeVisible();
  expect(within(card('다가오는 행사와 회의')).getByRole('link', { name: '새 회의' })).toBeVisible();
});

test('조건에 맞는 글·행사·회의·경고를 보인다', async () => {
  feed.byStatus = [
    makePost({ id: 'p1', status: 'draft' }),
    makePost({ id: 'p2', status: 'failed', updatedAt: '2026-11-26T10:00:00+09:00' }),
    makePost({ id: 'p3', status: 'failed', updatedAt: '2026-10-01T10:00:00+09:00' }),
  ];
  feed.posts = [
    makePost({ id: 'p4', status: 'approved', scheduledAt: '2026-11-30T09:00:00+09:00' }),
  ];
  feed.events = [
    makeEvent(
      { date: { value: '2026-12-10', confirmed: true } },
      { id: 'e1', title: '가까운 행사' },
    ),
    makeEvent({ date: { value: '2027-03-10', confirmed: true } }, { id: 'e2', title: '먼 행사' }),
  ];
  feed.meetings = [
    {
      id: 'm1',
      eventId: null,
      title: '주간 회의',
      heldAt: '2026-11-30T19:00:00+09:00',
      attendees: [],
      status: 'open',
    },
  ];
  render(<TodayBoard now={now} />, { wrapper: wrap });

  expect(await within(card('승인 대기 글')).findAllByRole('link')).toHaveLength(1);
  expect(await within(card('이번 주 예약·게시')).findAllByRole('link')).toHaveLength(1);
  const upcoming = card('다가오는 행사와 회의');
  expect(await within(upcoming).findByRole('link', { name: /가까운 행사/ })).toBeInTheDocument();
  expect(within(upcoming).queryByText(/먼 행사/)).toBeNull();
  expect(within(upcoming).getByRole('link', { name: /주간 회의/ })).toBeInTheDocument();
  expect(within(upcoming).getByText('행사')).toBeInTheDocument();
  expect(within(upcoming).getByText('회의')).toBeInTheDocument();
  const warnings = card('경고');
  expect(await within(warnings).findByText(/한도의 80%/)).toBeInTheDocument();
  expect(within(warnings).getByText(/생성에 실패한 글 1건/)).toBeInTheDocument();
});

test('읽지 못하면 카드에 오류와 다시 시도를 보인다', async () => {
  feed.fail = true;
  render(<TodayBoard now={now} />, { wrapper: wrap });
  expect(await within(card('승인 대기 글')).findByRole('alert')).toBeInTheDocument();
  expect(
    within(card('승인 대기 글')).getByRole('button', { name: '다시 시도' }),
  ).toBeInTheDocument();
});
