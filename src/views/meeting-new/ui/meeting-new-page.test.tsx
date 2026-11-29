import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@tanstack/react-query', () => ({ useQuery: () => ({ isError: false, data: undefined }) }));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: () => ({
    data: [
      makeEvent({}, { id: 'e1', title: 'DevFest' }),
      makeEvent({}, { id: 'e2', title: 'Builder Day' }),
    ],
  }),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: vi.fn(),
}));
vi.mock('@/features/schedule-meeting', () => ({ createMeetingRequest: vi.fn() }));
vi.mock('@/entities/settings', () => ({ getSettings: vi.fn() }));

import { MeetingNewPage } from './meeting-new-page';

afterEach(cleanup);

test('eventId를 받으면 그 행사를 미리 고른다', () => {
  render(<MeetingNewPage eventId="e2" />);
  expect(screen.getByLabelText('행사')).toHaveValue('e2');
});

test('eventId가 없으면 일반 회의로 시작한다', () => {
  render(<MeetingNewPage />);
  expect(screen.getByLabelText('행사')).toHaveValue('');
});
