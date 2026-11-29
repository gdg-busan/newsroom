import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { initialSchedule, makeEvent } from '@/entities/event';
import type { Meeting } from '@/entities/meeting';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';

// 구독은 가짜로 두고 행사 양식은 실제 것을 쓴다(탭을 오가도 입력이 남는지 본다).
const data = vi.hoisted(() => ({ meetings: [] as unknown[], search: '' }));
const replace = vi.fn();
// 구독 값은 저장소가 바꾸기 전까지 같은 객체다.
const event = makeEvent(
  {
    name: { value: '예시 행사' },
    date: { value: '2026-12-12', confirmed: true },
    startTime: { value: '14:00', confirmed: true },
    venue: { value: '부산 예시홀', confirmed: true },
  },
  { title: '예시 행사', schedule: initialSchedule(DEFAULT_AUTO_SCHEDULE, true) },
);
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data:
      key[0] === 'meetings'
        ? data.meetings
        : key[0] === 'posts'
          ? []
          : key[0] === 'surveys' || key[0] === 'settings'
            ? null
            : event,
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isPending: false, isError: false, data: undefined }),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace }),
  useSearchParams: () => new URLSearchParams(data.search),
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

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  // 행사 12.12 기준 광고(11.21)·모집 오픈(11.28)은 지났고 카운트다운 D-7(12.05)이 다음이다.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T09:00:00+09:00'));
});
afterAll(() => vi.useRealTimers());
beforeEach(() => {
  data.meetings = [];
  data.search = '';
});
afterEach(() => {
  cleanup();
  replace.mockReset();
});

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

test('탭은 다섯 개이고 기본은 「개요」다. 「회의」 「일정·글」·「회의」 탭 글자 뒤에 글 줄 수·회의 수가 붙는다', () => {
  data.meetings = [meeting('m1'), meeting('m2')];
  render(<EventDetail id="e1" />);
  const tabs = screen.getAllByRole('tab');
  expect(tabs.map((t) => t.textContent)).toEqual(['개요', '일정·글 8', '회의 2', '운영', '후기']);
  expect(screen.getByRole('tab', { name: '개요' })).toHaveAttribute('aria-selected', 'true');
});

test('?tab=ops로 열면 「운영」 탭이 선택되어 있다', () => {
  data.search = 'tab=ops';
  render(<EventDetail id="e1" />);
  expect(screen.getByRole('tab', { name: '운영' })).toHaveAttribute('aria-selected', 'true');
});

test('탭을 누르면 주소의 tab 값을 바꾼다(스크롤은 그대로)', async () => {
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  await user.click(screen.getByRole('tab', { name: /일정·글/ }));
  expect(replace).toHaveBeenCalledWith('?tab=posts', { scroll: false });
  expect(screen.getByRole('tab', { name: /일정·글/ })).toHaveAttribute('aria-selected', 'true');
});

test('개요에서 바꾼 행사명은 다른 탭에 갔다 와도 남아 있고 저장 바가 보인다', async () => {
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  const name = screen.getByLabelText('행사명');
  await user.clear(name);
  await user.type(name, '바꾼 행사');
  await user.click(screen.getByRole('tab', { name: '운영' }));
  await user.click(screen.getByRole('tab', { name: '개요' }));
  expect(screen.getByLabelText('행사명')).toHaveValue('바꾼 행사');
  expect(screen.getByRole('button', { name: '저장' })).toBeInTheDocument();
});

test('머리에 날짜·시각, 장소, 다음 게시, 미확정 공개 정보 수를 보인다', () => {
  render(<EventDetail id="e1" />);
  expect(screen.getByText('2026.12.12 (토) 14:00')).toBeInTheDocument();
  expect(screen.getByText('부산 예시홀')).toBeInTheDocument();
  expect(screen.getByText('다음 게시 카운트다운 D-7 · 12.05')).toBeInTheDocument();
  expect(screen.getByText('공개 정보 미확정 10')).toBeInTheDocument();
});

test('「행사 삭제」는 「운영」 탭 맨 아래 「위험 구역」 패널에 있다', () => {
  render(<EventDetail id="e1" />);
  const ops = screen.getByRole('tabpanel', { name: '운영' });
  const regions = within(ops).getAllByRole('region');
  const danger = regions.at(-1) as HTMLElement;
  expect(danger).toHaveAccessibleName('위험 구역');
  expect(within(danger).getByRole('button', { name: '행사 삭제' })).toBeInTheDocument();
});

test('「후기」 탭에 「후기 재료」와 「만족도」 패널이 있다', () => {
  render(<EventDetail id="e1" surveyDashboard={<p>만족도 대시보드</p>} />);
  const review = screen.getByRole('tabpanel', { name: '후기' });
  expect(within(review).getByRole('region', { name: '후기 재료' })).toBeInTheDocument();
  const survey = within(review).getByRole('region', { name: '만족도' });
  expect(within(survey).getByText('만족도 대시보드')).toBeInTheDocument();
});
