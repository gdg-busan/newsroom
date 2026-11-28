import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createStore, Provider } from 'jotai';
import type { ReactNode } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';

const data = vi.hoisted(() => ({ posts: [] as unknown[], events: [] as unknown[] }));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data: key[0] === 'posts' ? data.posts : data.events,
  }),
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  subscribePosts: vi.fn(),
}));
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  subscribeEvents: vi.fn(),
}));

import { calendarMonthAtom } from '../model/calendar-atoms';
import { PublishCalendar } from './publish-calendar';

afterEach(cleanup);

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
  const table = screen.getByRole('table', { name: '2026년 12월 발행 일정' });
  const heads = within(table).getAllByRole('columnheader');
  expect(heads.map((h) => h.textContent)).toEqual(['월', '화', '수', '목', '금', '토', '일']);
  expect(heads.every((h) => h.getAttribute('scope') === 'col')).toBe(true);
  expect(screen.getByRole('link', { name: 'DevFest 후기 승인' })).toHaveAttribute(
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
  expect(screen.getByRole('table', { name: '2027년 1월 발행 일정' })).toBeInTheDocument();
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
    screen.getByRole('link', { name: '삭제된 행사 · DevFest 후기 게시 완료' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: '삭제된 행사 후기 게시 완료' })).toBeInTheDocument();
});

test('삭제된 행사 글의 범례 색은 달력 띠 색과 같다', () => {
  data.events = [];
  data.posts = [
    makePost({ id: 'd1', eventId: 'gone', stage: 'review', scheduledAt: '2026-12-03T03:00:00Z' }),
  ];
  setup();
  const swatch = within(screen.getByRole('list', { name: '행사 색' })).getByText('삭제된 행사')
    .firstElementChild as HTMLElement;
  const chip = screen.getByRole('link', { name: /삭제된 행사 후기/ });
  expect(swatch.style.borderColor).not.toBe('');
  expect(swatch.style.borderColor).toBe(chip.style.borderColor);
});
