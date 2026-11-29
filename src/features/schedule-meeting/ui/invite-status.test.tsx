import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { Meeting, MeetingCalendar } from '@/entities/meeting';

const sendInviteRequest = vi.fn();
vi.mock('../api/meeting-client', () => ({
  sendInviteRequest: (...a: unknown[]) => sendInviteRequest(...a),
}));

import { InviteStatus } from './invite-status';

afterEach(() => {
  cleanup();
  sendInviteRequest.mockReset();
});

const meeting = (calendar?: MeetingCalendar): Meeting => ({
  id: 'm1',
  eventId: null,
  title: '회의',
  heldAt: '2026-12-03T19:00:00+09:00',
  attendees: [],
  status: 'open',
  calendar,
});

test('created면 Meet 참여·캘린더에서 보기 링크를 새 탭으로 보인다', () => {
  render(
    <InviteStatus
      meeting={meeting({
        status: 'created',
        eventId: 'g1',
        htmlLink: 'https://calendar.example/g1',
        meetUrl: 'https://meet.example/abc',
      })}
    />,
  );
  const meet = screen.getByRole('link', { name: 'Meet 참여' });
  const cal = screen.getByRole('link', { name: '캘린더에서 보기' });
  expect(meet).toHaveAttribute('href', 'https://meet.example/abc');
  expect(cal).toHaveAttribute('href', 'https://calendar.example/g1');
  for (const a of [meet, cal]) {
    expect(a).toHaveAttribute('target', '_blank');
    expect(a).toHaveAttribute('rel', 'noreferrer');
  }
  expect(screen.queryByRole('button')).toBeNull();
});

test('created인데 meetUrl이 비면 Meet 참여를 숨긴다', () => {
  render(
    <InviteStatus
      meeting={meeting({ status: 'created', eventId: 'g1', htmlLink: 'https://c/x', meetUrl: '' })}
    />,
  );
  // React는 빈 href를 지워 role로는 빈 링크가 잡히지 않는다. 글자로 확인한다.
  expect(screen.queryByText('Meet 참여')).toBeNull();
  expect(screen.getByRole('link', { name: '캘린더에서 보기' })).toBeInTheDocument();
});

test.each([
  ['notConnected', 'Google Calendar가 연결되지 않았습니다.'],
  ['reauth', 'Google Calendar 연결이 끊겼습니다. 개발 담당에게 다시 연결을 요청해 주세요.'],
  ['error', 'Google Calendar 요청이 실패했습니다.'],
] as const)(
  'failed(%s)면 실패와 이유를 보이고 다시 보내기를 한 번 부른다',
  async (reason, text) => {
    sendInviteRequest.mockResolvedValue({ status: 'failed', reason });
    const user = userEvent.setup();
    render(<InviteStatus meeting={meeting({ status: 'failed', reason })} />);
    expect(screen.getByText('캘린더 초대를 보내지 못했습니다.')).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '다시 보내기' }));
    expect(sendInviteRequest).toHaveBeenCalledTimes(1);
    expect(sendInviteRequest).toHaveBeenCalledWith('m1');
  },
);

test('초대가 없으면 캘린더 초대 보내기 버튼이 있고 진행 중에는 비활성이다', async () => {
  sendInviteRequest.mockReturnValue(new Promise(() => undefined));
  const user = userEvent.setup();
  render(<InviteStatus meeting={meeting()} />);
  const button = screen.getByRole('button', { name: '캘린더 초대 보내기' });
  await user.click(button);
  expect(button).toBeDisabled();
  await user.click(button);
  expect(sendInviteRequest).toHaveBeenCalledTimes(1);
});

test('요청이 실패하면 서버 메시지 대신 정해진 문구로 알리고 다시 누를 수 있다', async () => {
  sendInviteRequest.mockRejectedValue(new Error('서버 내부 메시지'));
  const user = userEvent.setup();
  render(<InviteStatus meeting={meeting()} />);
  await user.click(screen.getByRole('button', { name: '캘린더 초대 보내기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '캘린더 초대를 보내지 못했습니다. 다시 시도해 주세요.',
  );
  expect(screen.queryByText(/서버 내부 메시지/)).toBeNull();
  expect(screen.getByRole('button', { name: '캘린더 초대 보내기' })).toBeEnabled();
});
