import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({
  push: vi.fn(),
  deleteMeetingRequest: vi.fn(),
  meeting: {} as Record<string, unknown>,
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: h.push }) }));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  subscribeMeeting: (_id: string, onData: (m: unknown) => void) => {
    onData(h.meeting);
    return () => {};
  },
  subscribeBlocks: (_id: string, onData: (b: unknown[]) => void) => {
    onData([]);
    return () => {};
  },
}));
vi.mock('@/entities/task', async (orig) => ({
  ...(await orig<typeof import('@/entities/task')>()),
  subscribeTasks: (_e: unknown, onData: (t: unknown[]) => void) => {
    onData([]);
    return () => {};
  },
}));
vi.mock('@/features/auth', () => ({
  useOperator: () => ({ status: 'ok', email: 'a@gdg.dev', getIdToken: async () => 't' }),
}));
vi.mock('@/features/edit-event', () => ({ saveEvent: vi.fn() }));
vi.mock('@/features/edit-meeting', () => ({ BlockEditor: () => null, TaskFollowUp: () => null }));
vi.mock('@/features/extract-meeting', () => ({ ExtractionPanel: () => null }));
vi.mock('@/features/schedule-meeting', () => ({
  InviteStatus: () => null,
  deleteMeetingRequest: h.deleteMeetingRequest,
}));

import { MeetingBoard } from './meeting-board';

const MEETING = {
  id: 'm1',
  eventId: null,
  title: '준비 회의',
  heldAt: '2026-12-03T19:00:00+09:00',
  attendees: [],
  status: 'open',
};
const wrap = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    {children}
  </QueryClientProvider>
);
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

async function confirmDelete() {
  render(<MeetingBoard id="m1" />, { wrapper: wrap });
  await userEvent.click(await screen.findByRole('button', { name: '회의 삭제' }));
  await userEvent.click(screen.getByRole('button', { name: '정말 삭제' }));
}

test('「회의 삭제」 → 「정말 삭제」면 서버에 지우기를 요청하고 회의 목록으로 간다', async () => {
  h.meeting = MEETING;
  h.deleteMeetingRequest.mockResolvedValue(undefined);
  await confirmDelete();
  expect(h.deleteMeetingRequest).toHaveBeenCalledWith('m1');
  expect(h.push).toHaveBeenCalledWith('/meetings');
});

test('삭제가 막히면 서버 문구를 알리고 화면에 남는다', async () => {
  h.meeting = MEETING;
  const error =
    '캘린더 일정을 취소하지 못해 회의를 삭제하지 않았습니다. 잠시 뒤 다시 시도해 주세요.';
  h.deleteMeetingRequest.mockRejectedValue(new Error(error));
  await confirmDelete();
  expect((await screen.findByText(error)).closest('[role="alert"]')).not.toBeNull();
  expect(h.push).not.toHaveBeenCalled();
});

test('캘린더 일정이 있을 때만 취소 메일 안내를 보인다', async () => {
  h.meeting = MEETING;
  render(<MeetingBoard id="m1" />, { wrapper: wrap });
  await screen.findByRole('button', { name: '회의 삭제' });
  expect(screen.queryByText('참석자에게 취소 메일이 갑니다.')).toBeNull();
  cleanup();
  h.meeting = {
    ...MEETING,
    calendar: { status: 'created', eventId: 'ev1', htmlLink: 'h', meetUrl: 'm' },
  };
  render(<MeetingBoard id="m1" />, { wrapper: wrap });
  expect(await screen.findByText('참석자에게 취소 메일이 갑니다.')).toBeInTheDocument();
});
