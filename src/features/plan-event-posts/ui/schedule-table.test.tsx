import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { initialSchedule, makeEvent } from '@/entities/event';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';

const saved = vi.hoisted(() => ({ calls: [] as unknown[] }));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  saveSchedule: async (...args: unknown[]) => void saved.calls.push(args),
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: (_f: unknown, onData: (p: unknown[]) => void) => {
    setTimeout(() => onData([]));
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

test('지난 단계·확정 필요 단계를 보이고, 지난 단계도 지금 만들 수 있다', async () => {
  const onCreate = vi.fn(async () => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ScheduleTable event={event} onCreate={onCreate} />
    </QueryClientProvider>,
  );
  const teaser = (await screen.findByRole('rowheader', { name: '광고' })).closest('tr');
  expect(within(teaser as HTMLElement).getByText('지남')).toBeInTheDocument();
  const dayBefore = screen.getByRole('rowheader', { name: '전날 안내' }).closest('tr');
  expect(within(dayBefore as HTMLElement).getByText('확정 필요')).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: '카운트다운 D-7' })).toBeInTheDocument();

  await userEvent.click(screen.getByRole('button', { name: '광고 지금 만들기' }));
  expect(onCreate).toHaveBeenCalledWith(
    expect.objectContaining({ stage: 'teaser', postId: 'e1__teaser' }),
  );
  expect(await screen.findByText('광고 초안을 만들기 시작했습니다')).toBeInTheDocument();

  await userEvent.click(screen.getByRole('checkbox', { name: '카운트다운 D-3 켜기' }));
  const [id, schedule] = saved.calls.at(-1) as [string, { countdown: { off: number[] } }];
  expect(id).toBe('e1');
  expect(schedule.countdown.off).toEqual([3]);
});
