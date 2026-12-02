import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makeSurvey } from '@/entities/survey';

const saveEvent = vi.fn();
// 구독 값은 저장소가 바꾸기 전까지 같은 객체다. 렌더마다 새로 만들면 실제 구독과 다르게 동작한다.
const event = makeEvent();
const themes = {
  good: [{ keyword: '발표', summary: '발표가 좋았다', count: 3 }],
  improve: [],
  topics: [],
  insights: [],
};
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data:
      key[0] === 'meetings' || key[0] === 'posts'
        ? []
        : key[0] === 'surveys'
          ? makeSurvey({ themes })
          : key[0] === 'settings'
            ? null
            : event,
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isPending: false, isError: false, data: undefined }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/shared/lib/google', () => ({
  useGoogleConnection: () => ({ data: { connected: true, canReadSheets: true } }),
}));
vi.mock('@/features/edit-event', async (orig) => ({
  ...(await orig<typeof import('@/features/edit-event')>()),
  saveEvent: (...a: unknown[]) => saveEvent(...a),
}));
vi.mock('@/features/generate-post', () => ({ useRequestGeneration: () => ({}) }));
vi.mock('@/features/link-ticketa', () => ({ TicketaPanel: () => null }));
vi.mock('@/features/plan-event-posts', () => ({
  ReviewPostAction: () => null,
  ScheduleTable: () => null,
}));
vi.mock('@/features/upload-review-photos', () => ({ ReviewPhotoGrid: () => null }));

import { EventDetail } from './event-detail';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  cleanup();
  saveEvent.mockReset();
});

test('「만족도 요약에 넣기」는 만족도 요약 칸만 채우고, 저장 바의 「저장」을 눌러야 저장된다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  const summary = screen.getByLabelText('만족도 요약');
  await user.click(screen.getByRole('button', { name: '만족도 요약에 넣기' }));
  expect((summary as HTMLTextAreaElement).value).toContain('발표: 발표가 좋았다 (3명)');
  expect(saveEvent).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(() => expect(saveEvent).toHaveBeenCalledOnce());
  expect(saveEvent.mock.calls[0][1].surveySummary).toContain('발표: 발표가 좋았다 (3명)');
});

test('여러 구역을 한 번에 저장하면 뒤 구역은 앞 구역을 저장한 행사 위에 얹는다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  await user.type(screen.getByLabelText('장소'), '예시홀');
  await user.type(screen.getByLabelText('회고'), '좋았다');
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(() => expect(saveEvent).toHaveBeenCalledTimes(2));
  const [prev, next] = saveEvent.mock.calls[1];
  // 재확인 비교도 첫 저장 뒤 상태를 기준으로 한다.
  expect(prev.public.venue.value).toBe('예시홀');
  expect(next.public.venue.value).toBe('예시홀');
  expect(next.retro).toBe('좋았다');
});

test('숨은 탭의 구역이 검사에 실패하면 아무 구역도 저장하지 않고 그 탭의 첫 오류 필드로 간다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  await user.type(screen.getByLabelText('장소'), '예시홀');
  await user.type(screen.getByLabelText('구글 포토 앨범 링크'), 'http://album');
  expect(screen.getByRole('tab', { name: '개요' })).toHaveAttribute('aria-selected', 'true');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('입력한 값을 확인해 주세요.')).toHaveAttribute('role', 'alert');
  expect(screen.queryByText('저장하지 못했습니다. 다시 시도해 주세요.')).not.toBeInTheDocument();
  expect(saveEvent).not.toHaveBeenCalled();
  expect(screen.getByRole('tab', { name: '후기' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('구글 포토 앨범 링크')).toHaveFocus();
});

test('개요의 제목을 비우고 후기 탭에서 저장하면 개요로 옮겨 제목에 포커스한다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  await user.clear(screen.getByLabelText('행사 제목'));
  await user.click(screen.getByRole('tab', { name: '후기' }));
  await user.type(screen.getByLabelText('회고'), '좋았다');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('입력한 값을 확인해 주세요.')).toBeInTheDocument();
  expect(saveEvent).not.toHaveBeenCalled();
  expect(screen.getByRole('tab', { name: '개요' })).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByLabelText('행사 제목')).toHaveFocus();
});

test('저장 전 검사에 실패한 뒤 값을 고치면 「저장」을 다시 누르지 않아도 오류 표시가 사라진다', async () => {
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  const title = screen.getByLabelText('행사 제목');
  await user.clear(title);
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('행사 제목을 입력해 주세요')).toBeInTheDocument();
  await user.type(title, '고친 제목');
  expect(screen.queryByText('행사 제목을 입력해 주세요')).not.toBeInTheDocument();
  expect(title).toHaveAttribute('aria-invalid', 'false');
  expect(saveEvent).not.toHaveBeenCalled();
});

test('후기 링크를 저장해도 사진 카드 묶음은 지금 값을 그대로 둔다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const before = event.review;
  event.review = { ...before, photoCardSizes: [2, 4] };
  try {
    const user = userEvent.setup();
    render(<EventDetail id="e1" />);
    await user.type(screen.getByLabelText('구글 포토 앨범 링크'), 'https://example.test/album');
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(saveEvent).toHaveBeenCalledOnce());
    expect(saveEvent.mock.calls[0][1].review).toEqual({
      albumUrl: 'https://example.test/album',
      sheetUrl: '',
      photoCardSizes: [2, 4],
    });
  } finally {
    event.review = before;
  }
});
