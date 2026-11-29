import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { MeetingCalendar } from '@/entities/meeting';

const push = vi.fn();
let formProps: {
  defaultEventId?: string;
  defaultDate?: string;
  onCreated: (r: { id: string; calendar: MeetingCalendar | null }) => void;
};

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/schedule-meeting', () => ({
  MeetingForm: (p: typeof formProps) => {
    formProps = p;
    return null;
  },
}));

import { MeetingNewPage } from './meeting-new-page';

afterEach(() => {
  cleanup();
  push.mockReset();
});

test('eventId·date를 양식에 넘긴다', () => {
  render(<MeetingNewPage eventId="e2" date="2026-12-03" />);
  expect(screen.getByRole('heading', { level: 1, name: '새 회의' })).toBeInTheDocument();
  expect(formProps).toMatchObject({ defaultEventId: 'e2', defaultDate: '2026-12-03' });
});

test('만든 뒤 회의 화면으로 이동한다(초대가 실패해도 이동한다)', () => {
  render(<MeetingNewPage />);
  formProps.onCreated({ id: 'm1', calendar: { status: 'failed', reason: 'error' } });
  expect(push).toHaveBeenCalledWith('/meetings/m1');
});
