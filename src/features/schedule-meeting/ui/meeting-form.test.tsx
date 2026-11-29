import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import type { GoogleConnectionStatus } from '@/shared/lib/google';

const createMeetingRequest = vi.fn();
let connection: { data?: GoogleConnectionStatus; isError?: boolean } = {};

vi.mock('../api/meeting-client', () => ({
  createMeetingRequest: (...a: unknown[]) => createMeetingRequest(...a),
}));
vi.mock('@/shared/lib/google', () => ({ useGoogleConnection: () => connection }));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isError: false, data: { allowlist: ['a@gdg.dev', 'b@gdg.dev'] } }),
}));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: () => ({ data: [makeEvent({}, { id: 'e1', title: 'DevFest' })] }),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: vi.fn(),
}));
vi.mock('@/entities/settings', () => ({ getSettings: vi.fn() }));

import { MeetingForm } from './meeting-form';

// jsdom에는 Radix Select가 쓰는 scrollIntoView·포인터 캡처와 Checkbox가 쓰는 ResizeObserver가 없다.
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
});
beforeEach(() => {
  connection = {
    data: {
      connected: true,
      accountEmail: 'contact@example.com',
      needsReauth: false,
      canReadSheets: false,
    },
  };
  createMeetingRequest.mockResolvedValue({ id: 'm1', calendar: null });
});
afterEach(() => {
  cleanup();
  createMeetingRequest.mockReset();
});

function setup(props: Partial<Parameters<typeof MeetingForm>[0]> = {}) {
  const onCreated = vi.fn();
  render(<MeetingForm onCreated={onCreated} {...props} />);
  return { onCreated, user: userEvent.setup() };
}

async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>, date = '2026-12-03') {
  await user.type(screen.getByLabelText('제목'), '준비 회의');
  fireEvent.change(screen.getByLabelText('날짜'), { target: { value: date } });
  fireEvent.change(screen.getByLabelText('시각'), { target: { value: '19:00' } });
  await user.click(screen.getByRole('button', { name: '회의 만들기' }));
}

test('defaultDate로 날짜를 채우고 시각은 비워 두며, 서울 시각으로 합쳐 보낸다', async () => {
  const { onCreated, user } = setup({ defaultDate: '2026-12-03' });
  expect(screen.getByLabelText('날짜')).toHaveValue('2026-12-03');
  expect(screen.getByLabelText('시각')).toHaveValue('');
  await user.type(screen.getByLabelText('제목'), '준비 회의');
  fireEvent.change(screen.getByLabelText('시각'), { target: { value: '19:00' } });
  await user.click(screen.getByRole('button', { name: '회의 만들기' }));
  expect(createMeetingRequest).toHaveBeenCalledWith({
    eventId: null,
    title: '준비 회의',
    heldAt: '2026-12-03T19:00:00+09:00',
    durationMinutes: 60,
    attendees: [],
    sendInvite: true,
  });
  expect(onCreated).toHaveBeenCalledWith({ id: 'm1', calendar: null });
});

test('defaultDate가 YYYY-MM-DD가 아니면 무시한다', () => {
  setup({ defaultDate: 'nope' });
  expect(screen.getByLabelText('날짜')).toHaveValue('');
});

test('defaultEventId로 행사를 미리 고르고 고른 참석자를 보낸다', async () => {
  const { user } = setup({ defaultEventId: 'e1' });
  expect(screen.getByLabelText('행사')).toHaveValue('e1');
  await user.click(screen.getByRole('checkbox', { name: 'b@gdg.dev' }));
  await fillAndSubmit(user);
  expect(createMeetingRequest).toHaveBeenCalledWith(
    expect.objectContaining({ eventId: 'e1', attendees: ['b@gdg.dev'] }),
  );
});

test('길이는 1시간이 기본이고 2시간을 고르면 120분으로 보낸다', async () => {
  const { user } = setup();
  expect(screen.getByLabelText('길이')).toHaveTextContent('1시간');
  await user.click(screen.getByLabelText('길이'));
  for (const name of ['30분', '1시간', '1시간 30분', '2시간'])
    expect(screen.getByRole('option', { name })).toBeInTheDocument();
  await user.click(screen.getByRole('option', { name: '2시간' }));
  await fillAndSubmit(user);
  expect(createMeetingRequest).toHaveBeenCalledWith(
    expect.objectContaining({ durationMinutes: 120 }),
  );
});

test('초대 체크를 끄면 sendInvite: false로 보낸다', async () => {
  const { user } = setup();
  const invite = screen.getByRole('checkbox', { name: 'Google Calendar로 초대 보내기' });
  expect(invite).toBeChecked();
  await user.click(invite);
  await fillAndSubmit(user);
  expect(createMeetingRequest).toHaveBeenCalledWith(expect.objectContaining({ sendInvite: false }));
});

test('연결이 없으면 초대 체크가 꺼지고 비활성이며 안내를 보이고 sendInvite: false로 보낸다', async () => {
  connection = {
    data: { connected: false, accountEmail: null, needsReauth: false, canReadSheets: false },
  };
  const { user } = setup();
  const invite = screen.getByRole('checkbox', { name: 'Google Calendar로 초대 보내기' });
  expect(invite).not.toBeChecked();
  expect(invite).toBeDisabled();
  expect(
    screen.getByText('Google Calendar가 연결되지 않아 초대를 보낼 수 없습니다.'),
  ).toBeInTheDocument();
  await fillAndSubmit(user);
  expect(createMeetingRequest).toHaveBeenCalledWith(expect.objectContaining({ sendInvite: false }));
});

test('다시 연결이 필요하면 초대 체크가 비활성이고 개발 담당에게 요청하라고 안내한다', () => {
  connection = {
    data: {
      connected: true,
      accountEmail: 'contact@example.com',
      needsReauth: true,
      canReadSheets: false,
    },
  };
  setup();
  expect(screen.getByRole('checkbox', { name: 'Google Calendar로 초대 보내기' })).toBeDisabled();
  expect(
    screen.getByText(
      'Google Calendar 연결이 끊겨 초대를 보낼 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.',
    ),
  ).toBeInTheDocument();
});

test('제출 중에는 버튼이 비활성이다', async () => {
  createMeetingRequest.mockReturnValue(new Promise(() => undefined));
  const { user } = setup();
  await fillAndSubmit(user);
  expect(screen.getByRole('button', { name: '회의 만들기' })).toBeDisabled();
});

test('서버 오류면 다시 시도하라고 알리고 onCreated를 부르지 않는다', async () => {
  createMeetingRequest.mockRejectedValue(new Error('boom'));
  const { onCreated, user } = setup();
  await fillAndSubmit(user);
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '회의를 만들지 못했습니다. 다시 시도해 주세요.',
  );
  expect(onCreated).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: '회의 만들기' })).toBeEnabled();
});

test('참석자 위에 「전체 선택」이 있고 처음에는 아무도 고르지 않았다', () => {
  setup();
  const all = screen.getByRole('checkbox', { name: '전체 선택' }) as HTMLInputElement;
  expect(all).not.toBeChecked();
  expect(all.indeterminate).toBe(false);
  expect(screen.getByRole('checkbox', { name: 'a@gdg.dev' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'b@gdg.dev' })).not.toBeChecked();
});

test('「전체 선택」을 누르면 모든 참석자를 보내고, 다시 누르면 모두 푼다', async () => {
  const { user } = setup();
  const all = screen.getByRole('checkbox', { name: '전체 선택' });
  await user.click(all);
  expect(all).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'a@gdg.dev' })).toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'b@gdg.dev' })).toBeChecked();
  await fillAndSubmit(user);
  expect(createMeetingRequest).toHaveBeenCalledWith(
    expect.objectContaining({ attendees: ['a@gdg.dev', 'b@gdg.dev'] }),
  );
  await user.click(all);
  expect(all).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'a@gdg.dev' })).not.toBeChecked();
  expect(screen.getByRole('checkbox', { name: 'b@gdg.dev' })).not.toBeChecked();
});

test('한 명만 고르면 「전체 선택」이 중간 상태이고, 마저 고르면 선택 상태가 된다', async () => {
  const { user } = setup();
  const all = screen.getByRole('checkbox', { name: '전체 선택' }) as HTMLInputElement;
  await user.click(screen.getByRole('checkbox', { name: 'a@gdg.dev' }));
  expect(all.indeterminate).toBe(true);
  expect(all).not.toBeChecked();
  await user.click(screen.getByRole('checkbox', { name: 'b@gdg.dev' }));
  expect(all.indeterminate).toBe(false);
  expect(all).toBeChecked();
});
