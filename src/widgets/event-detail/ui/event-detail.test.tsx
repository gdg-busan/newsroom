import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import type { Meeting } from '@/entities/meeting';

// 회의 목록의 「Meet」 링크만 본다. 구독·양식·하위 기능은 가짜로 둔다.
const data = vi.hoisted(() => ({ meetings: [] as unknown[] }));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data: key[0] === 'meetings' ? data.meetings : key[0] === 'surveys' ? null : makeEvent(),
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isPending: false, isError: false, data: undefined }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/features/edit-event', () => ({
  EventForm: () => null,
  saveEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));
vi.mock('@/features/generate-post', () => ({ useRequestGeneration: () => ({}) }));
vi.mock('@/features/link-ticketa', () => ({ TicketaPanel: () => null }));
vi.mock('@/features/import-survey', () => ({ SurveyImport: () => null }));
vi.mock('@/features/plan-event-posts', () => ({
  ReviewPostAction: () => null,
  ScheduleTable: () => null,
}));
vi.mock('@/features/upload-review-photos', () => ({ ReviewPhotoGrid: () => null }));

import { EventDetail } from './event-detail';

afterEach(cleanup);

const meeting = (id: string, calendar?: Meeting['calendar']): Meeting => ({
  id,
  eventId: 'e1',
  title: `회의 ${id}`,
  heldAt: '2026-12-03T19:00:00+09:00',
  attendees: [],
  status: 'open',
  calendar,
});

test('초대가 created이고 meetUrl이 있는 회의에만 Meet 링크를 새 탭으로 보인다', () => {
  data.meetings = [
    meeting('m1', { status: 'created', eventId: 'g1', htmlLink: 'h', meetUrl: 'https://meet/x' }),
    meeting('m2', { status: 'created', eventId: 'g2', htmlLink: 'h', meetUrl: '' }),
    meeting('m3', { status: 'failed', reason: 'error' }),
    meeting('m4'),
  ];
  render(<EventDetail id="e1" />);
  // 글자로 센다. React는 빈 href를 지워 role로는 빈 링크가 잡히지 않는다.
  expect(screen.getAllByText('Meet')).toHaveLength(1);
  const links = screen.getAllByRole('link', { name: 'Meet' });
  expect(links[0]).toHaveAttribute('href', 'https://meet/x');
  expect(links[0]).toHaveAttribute('target', '_blank');
  expect(links[0]).toHaveAttribute('rel', 'noreferrer');
});

test('후기 재료 구역은 「후기 재료」 제목이고 목차 id는 sec-retro 그대로다', () => {
  data.meetings = [];
  render(<EventDetail id="e1" />);
  expect(screen.getByRole('heading', { name: '후기 재료' })).toHaveAttribute('id', 'sec-retro');
  expect(screen.queryByText('회고·만족도')).toBeNull();
});
