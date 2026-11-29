import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore, Provider } from 'jotai';
import type { ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';
import { EVENT_TONES } from '@/shared/ui/event-color';

const data = vi.hoisted(() => ({
  posts: [] as unknown[],
  events: [] as unknown[],
  meetings: [] as unknown[],
}));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data: data[key[0] as 'posts' | 'events' | 'meetings'],
  }),
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: vi.fn(),
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  subscribeMeetingsBetween: vi.fn(),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: vi.fn(),
}));
// 양식 자체는 `meeting-form.test.tsx`가 본다. 여기서는 받은 날짜와 `onCreated` 연결만 본다.
const created = vi.hoisted(() => ({ calendar: null as unknown }));
vi.mock('@/features/schedule-meeting', () => ({
  MeetingForm: ({
    defaultDate,
    onCreated,
  }: {
    defaultDate?: string;
    onCreated: (r: { id: string; calendar: unknown }) => void;
  }) => (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCreated({ id: 'new1', calendar: created.calendar });
      }}
    >
      <label>
        날짜
        <input readOnly value={defaultDate ?? ''} />
      </label>
      <button type="submit">회의 만들기</button>
    </form>
  ),
}));

import { calendarMonthAtom } from '../model/calendar-atoms';
import { PublishCalendar } from './publish-calendar';

afterEach(() => {
  cleanup();
  data.meetings = [];
});

function setup(month = '2026-12') {
  const store = createStore();
  store.set(calendarMonthAtom, month);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>{children}</Provider>
  );
  return { store, ...render(<PublishCalendar />, { wrapper }) };
}

test('표에 caption과 요일 머리글이 있고 글 링크 이름에 상태가 들어간다', () => {
  data.events = [makeEvent({}, { id: 'e1', title: 'DevFest', color: 'blue' })];
  data.posts = [
    makePost({
      id: 'p1',
      eventId: 'e1',
      stage: 'review',
      status: 'approved',
      scheduledAt: '2026-12-01T03:00:00Z',
    }),
  ];
  setup();
  const table = screen.getByRole('table', { name: '2026년 12월 일정' });
  const heads = within(table).getAllByRole('columnheader');
  expect(heads.map((h) => h.textContent)).toEqual(['월', '화', '수', '목', '금', '토', '일']);
  expect(heads.every((h) => h.getAttribute('scope') === 'col')).toBe(true);
  expect(screen.getByRole('link', { name: 'DevFest 회고 승인' })).toHaveAttribute(
    'href',
    '/posts/p1',
  );
});

test('소식 글은 첫 카드 제목을 쓴다', () => {
  data.events = [];
  data.posts = [
    makePost({
      id: 'n1',
      kind: 'news',
      eventId: null,
      stage: null,
      scheduledAt: '2026-12-03T03:00:00Z',
    }),
  ];
  setup();
  expect(screen.getByRole('link', { name: '제목 1 초안' })).toBeInTheDocument();
});

test('이전 달·다음 달 버튼이 달을 바꾼다', async () => {
  data.events = [];
  data.posts = [];
  const user = userEvent.setup();
  const { store } = setup('2026-12');
  await user.click(screen.getByRole('button', { name: '다음 달' }));
  expect(store.get(calendarMonthAtom)).toBe('2027-01');
  expect(screen.getByRole('table', { name: '2027년 1월 일정' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '이전 달' }));
  await user.click(screen.getByRole('button', { name: '이전 달' }));
  expect(store.get(calendarMonthAtom)).toBe('2026-11');
});

test('행사가 삭제된 글은 남겨 둔 행사 이름과 함께 「삭제된 행사」로 보인다', () => {
  data.events = [];
  data.posts = [
    makePost({
      id: 'd1',
      eventId: 'gone',
      eventTitle: 'DevFest',
      stage: 'review',
      status: 'posted',
      scheduledAt: '2026-12-03T03:00:00Z',
    }),
    makePost({
      id: 'd2',
      eventId: 'gone2',
      stage: 'review',
      status: 'posted',
      scheduledAt: '2026-12-04T03:00:00Z',
    }),
  ];
  setup();
  expect(
    screen.getByRole('link', { name: '삭제된 행사 · DevFest 회고 게시 완료' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '삭제된 행사 회고 게시 완료' })).toBeInTheDocument();
});

test('삭제된 행사 글의 범례 색은 달력 띠 색과 같다', () => {
  data.events = [];
  data.posts = [
    makePost({ id: 'd1', eventId: 'gone', stage: 'review', scheduledAt: '2026-12-03T03:00:00Z' }),
  ];
  setup();
  const swatch = within(screen.getByRole('list', { name: '범례' })).getByText('삭제된 행사')
    .firstElementChild as HTMLElement;
  const chip = screen.getByRole('link', { name: /삭제된 행사 회고/ });
  expect(swatch.style.borderColor).not.toBe('');
  expect(swatch.style.borderColor).toBe(chip.style.borderColor);
});

test('행사는 그날 칸에 행사 색 띠로, 회의는 점과 시각으로 보이고 링크로 이어진다', () => {
  data.events = [
    makeEvent(
      { date: { value: '2026-12-10', confirmed: true } },
      { id: 'e1', title: 'DevFest', color: 'red' },
    ),
  ];
  data.posts = [];
  data.meetings = [
    {
      id: 'm1',
      title: '준비 회의',
      heldAt: '2026-12-10T19:30:00+09:00',
      eventId: 'e1',
      attendees: [],
      status: 'open',
    },
  ];
  setup();
  const band = screen.getByRole('link', { name: '행사 DevFest' });
  expect(band).toHaveAttribute('href', '/events/e1');
  expect(band.style.borderColor).not.toBe('');
  const meeting = screen.getByRole('link', { name: /19:30 준비 회의/ });
  expect(meeting).toHaveAttribute('href', '/meetings/m1');
  // 같은 날 칸 안에 있다.
  const cell = band.closest('td');
  expect(cell).toContainElement(meeting);
  expect(cell).toContainElement(within(cell as HTMLElement).getByText('12.10'));
});

test('범례의 행사·회의 색은 달력에 그려진 색과 같다', () => {
  data.events = [
    makeEvent(
      { date: { value: '2026-12-10', confirmed: true } },
      { id: 'e1', title: 'DevFest', color: 'green' },
    ),
  ];
  data.posts = [];
  data.meetings = [
    {
      id: 'm1',
      title: '준비 회의',
      heldAt: '2026-12-11T19:30:00+09:00',
      eventId: null,
      attendees: [],
      status: 'open',
    },
  ];
  setup();
  const legend = within(screen.getByRole('list', { name: '범례' }));
  const eventSwatch = legend.getByText('DevFest').firstElementChild as HTMLElement;
  const band = screen.getByRole('link', { name: '행사 DevFest' });
  expect(eventSwatch.style.borderColor).toBe(band.style.borderColor);
  expect(eventSwatch.style.backgroundColor).toBe(band.style.backgroundColor);
  const tone = EVENT_TONES.green;
  expect(band.style.borderColor).not.toBe('');
  expect(tone.core).toBeTruthy();
  const dotLegend = legend.getByText('회의').firstElementChild as HTMLElement;
  const dot = screen.getByRole('link', { name: /19:30 준비 회의/ })
    .firstElementChild as HTMLElement;
  expect(dotLegend.style.backgroundColor).not.toBe('');
  expect(dotLegend.style.backgroundColor).toBe(dot.style.backgroundColor);
});

test('아무것도 없는 달은 빈 상태를 보이고, 행사만 있어도 보이지 않는다', () => {
  data.events = [];
  data.posts = [];
  setup();
  expect(screen.getByText('이 달에 행사·회의·글이 없습니다.')).toBeInTheDocument();
  cleanup();
  data.events = [
    makeEvent({ date: { value: '2026-12-10', confirmed: true } }, { id: 'e1', title: 'DevFest' }),
  ];
  data.posts = [];
  setup();
  expect(screen.queryByText(/이 달에 행사/)).not.toBeInTheDocument();
});

test('좁은 화면에서는 표 대신 일정이 있는 날만 날짜별 목록으로 보인다', () => {
  const original = window.matchMedia;
  window.matchMedia = ((q: string) => ({
    matches: true,
    media: q,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
  try {
    data.events = [
      makeEvent({ date: { value: '2026-12-10', confirmed: true } }, { id: 'e1', title: 'DevFest' }),
    ];
    data.posts = [];
    data.meetings = [
      {
        id: 'm1',
        title: '준비 회의',
        heldAt: '2026-12-10T19:30:00+09:00',
        eventId: null,
        attendees: [],
        status: 'open',
      },
    ];
    setup();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const agenda = screen.getByRole('list', { name: '12월 일정' });
    const days = within(agenda).getAllByRole('listitem', { name: '' });
    expect(days).toHaveLength(1);
    expect(within(agenda).getByText('12.10')).toBeInTheDocument();
    expect(within(agenda).getByRole('link', { name: '행사 DevFest' })).toBeInTheDocument();
    expect(within(agenda).getByRole('link', { name: /19:30 준비 회의/ })).toBeInTheDocument();
    expect(
      within(agenda).getByRole('button', { name: '12월 10일 회의 만들기' }),
    ).toBeInTheDocument();
    cleanup();
    data.events = [];
    data.meetings = [];
    setup();
    expect(screen.getByText('이 달에 행사·회의·글이 없습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: '12월 일정' })).not.toBeInTheDocument();
  } finally {
    window.matchMedia = original;
  }
});

test('달력 머리 「새 회의」는 날짜 없이 대화상자를 연다', async () => {
  data.events = [];
  data.posts = [];
  const user = userEvent.setup();
  setup();
  await user.click(screen.getByRole('button', { name: '새 회의' }));
  const dialog = screen.getByRole('dialog', { name: '새 회의' });
  expect(within(dialog).getByLabelText('날짜')).toHaveValue('');
});

test('날짜 칸의 회의 만들기 버튼은 그 날짜로 대화상자를 열고, 만들면 닫히고 알림을 보인다', async () => {
  data.events = [];
  data.posts = [];
  created.calendar = null;
  const user = userEvent.setup();
  setup();
  // 스크린리더가 나중에 채워지는 알림을 읽도록 status 영역은 처음부터 있다.
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  const button = screen.getByRole('button', { name: '12월 3일 회의 만들기' });
  // 보이는 글자(「회의 만들기」)가 이름 안에 그대로 있다(WCAG 2.5.3).
  expect(button).toHaveTextContent(/^12월 3일 회의 만들기$/);
  expect(button.closest('td')).toContainElement(screen.getByText('12.03'));
  // 달 밖 칸(11월 30일)도 실제 날짜이므로 버튼이 있다.
  expect(screen.getByRole('button', { name: '11월 30일 회의 만들기' })).toBeInTheDocument();
  await user.click(button);
  const dialog = screen.getByRole('dialog', { name: '새 회의' });
  expect(within(dialog).getByLabelText('날짜')).toHaveValue('2026-12-03');
  await user.click(within(dialog).getByRole('button', { name: '회의 만들기' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const notice = screen.getByRole('status');
  expect(notice).toHaveTextContent('회의를 만들었습니다.');
  expect(notice).not.toHaveTextContent('캘린더 초대');
  expect(within(notice).getByRole('link', { name: '회의 열기' })).toHaveAttribute(
    'href',
    '/meetings/new1',
  );
  await user.click(within(notice).getByRole('button', { name: '닫기' }));
  expect(screen.queryByText('회의를 만들었습니다.')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
});

test('초대를 보내지 못했으면 알림에 함께 적고, 다음 만들기를 열면 알림이 사라진다', async () => {
  data.events = [];
  data.posts = [];
  created.calendar = { status: 'failed', reason: 'notConnected' };
  const user = userEvent.setup();
  setup();
  await user.click(screen.getByRole('button', { name: '12월 3일 회의 만들기' }));
  await user.click(screen.getByRole('button', { name: '회의 만들기' }));
  expect(screen.getByRole('status')).toHaveTextContent(
    '회의를 만들었습니다. 캘린더 초대는 보내지 못했습니다.',
  );
  await user.click(screen.getByRole('button', { name: '새 회의' }));
  expect(screen.queryByText(/회의를 만들었습니다/)).not.toBeInTheDocument();
});
