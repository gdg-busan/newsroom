import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makeTask } from '@/entities/task';

const data = vi.hoisted(() => ({
  meetings: [] as unknown[],
  events: [] as unknown[],
  tasks: [] as unknown[],
}));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data: data[key[0] as 'meetings' | 'events' | 'tasks'],
  }),
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  subscribeAllMeetings: vi.fn(),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: vi.fn(),
}));
vi.mock('@/entities/task', async (orig) => ({
  ...(await orig<typeof import('@/entities/task')>()),
  subscribeAllTasks: vi.fn(),
}));

import { MeetingsListPage } from './meetings-list-page';

afterEach(cleanup);

const meeting = (id: string, title: string, heldAt: string, eventId: string | null) => ({
  id,
  title,
  heldAt,
  eventId,
  attendees: [],
  status: 'open' as const,
});

test('회의를 표로 보이고 연결 행사와 할 일 수를 함께 보인다', () => {
  data.events = [makeEvent({}, { id: 'e1', title: 'DevFest', color: 'blue' })];
  data.meetings = [
    meeting('m2', '준비 회의', '2026-12-02T10:00:00+09:00', 'e1'),
    meeting('m1', '정기 회의', '2026-11-25T19:30:00+09:00', null),
    meeting('m0', '삭제된 행사 회의', '2026-11-20T19:30:00+09:00', 'gone'),
  ];
  data.tasks = [
    makeTask({ id: 't1', meetingId: 'm2' }),
    makeTask({ id: 't2', meetingId: 'm2' }),
    makeTask({ id: 't3', meetingId: 'm1' }),
  ];
  render(<MeetingsListPage />);
  expect(screen.getByRole('heading', { level: 1, name: '회의' })).toBeInTheDocument();
  const table = screen.getByRole('table', { name: '회의 목록' });
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent),
  ).toEqual(['날짜·시간', '제목', '연결 행사', '할 일 수']);
  const rows = within(table).getAllByRole('row').slice(1);
  expect(rows.map((r) => within(r).getAllByRole('cell').length)).toEqual([4, 4, 4]);
  // 입력 순서(최근순)를 그대로 보인다.
  expect(within(rows[0]).getByRole('link', { name: '준비 회의' })).toHaveAttribute(
    'href',
    '/meetings/m2',
  );
  expect(within(rows[0]).getByText('DevFest')).toBeInTheDocument();
  expect(within(rows[0]).getByText('2')).toBeInTheDocument();
  expect(within(rows[0]).getByText('12.02 10:00')).toBeInTheDocument();
  expect(within(rows[1]).queryByText('DevFest')).not.toBeInTheDocument();
  expect(within(rows[1]).getByText('1')).toBeInTheDocument();
  // 삭제된 행사의 회의는 연결 행사가 비어 있다.
  expect(within(rows[2]).getAllByRole('cell')[2]).toHaveTextContent(/^$/);
  expect(screen.getByRole('link', { name: '새 회의' })).toHaveAttribute('href', '/meetings/new');
});

test('회의가 없으면 빈 상태와 새 회의 행동을 보인다', () => {
  data.events = [];
  data.meetings = [];
  data.tasks = [];
  render(<MeetingsListPage />);
  expect(screen.getByText('아직 회의가 없습니다.')).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: '새 회의' }).length).toBeGreaterThan(0);
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});
