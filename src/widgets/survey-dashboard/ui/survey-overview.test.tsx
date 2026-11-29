import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makeSurvey } from '@/entities/survey';

const data = vi.hoisted(() => ({
  events: [] as unknown[],
  surveys: [] as unknown[],
  overview: null as unknown,
}));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: string[]) => ({
    isPending: false,
    isError: false,
    data: key[0] === 'events' ? data.events : key[0] === 'surveys' ? data.surveys : data.overview,
  }),
}));
const rebuild = vi.hoisted(() => vi.fn());
vi.mock('@/features/import-survey', () => ({ rebuildOverviewRequest: rebuild }));

import { SurveyOverview } from './survey-overview';

beforeEach(() => {
  rebuild.mockReset();
  data.events = [
    makeEvent({ date: { value: '2026-12-05' } }, { id: 'b', title: '두번째 행사' }),
    makeEvent({ date: { value: '2026-10-01' } }, { id: 'a', title: '첫 행사' }),
  ];
  data.surveys = [
    makeSurvey({ eventId: 'b' }),
    makeSurvey({
      eventId: 'a',
      columns: [{ header: '전반', kind: 'scale', category: 'overall' }],
      responses: [{ '0': 4 }, { '0': 5 }],
    }),
  ];
  data.overview = null;
});
afterEach(cleanup);

test('비교표는 행사 날짜순이고 없는 값은 줄표, 행사 이름은 링크다', () => {
  render(<SurveyOverview />);
  const heads = screen.getAllByRole('columnheader').map((h) => h.textContent);
  expect(heads).toEqual([
    '행사',
    '전반 만족도',
    '세션 내용',
    '주제 적합도',
    '도움 정도',
    '운영',
    '네트워킹',
    '재참여',
  ]);
  const rows = screen.getAllByRole('row').slice(1);
  expect(within(rows[0]).getByRole('link', { name: '첫 행사' })).toHaveAttribute(
    'href',
    '/events/a#sec-survey',
  );
  expect(within(rows[1]).getByRole('link', { name: '두번째 행사' })).toBeInTheDocument();
  expect(within(rows[0]).getAllByText('4.50').length).toBe(1);
  expect(within(rows[0]).getAllByText('—').length).toBe(6);
  expect(within(rows[1]).getByText('75.0%')).toBeInTheDocument();
});

test('설문이 없으면 안내만 보인다', () => {
  data.surveys = [];
  render(<SurveyOverview />);
  expect(
    screen.getByText(
      '가져온 설문이 없습니다. 행사 화면의 「후기 재료」에서 설문 시트를 가져와 주세요.',
    ),
  ).toBeInTheDocument();
});

test('종합이 없으면 정리하기, 누르면 요청 한 번', async () => {
  let done: (v: unknown) => void = () => {};
  rebuild.mockReturnValue(
    new Promise((r) => {
      done = r;
    }),
  );
  render(<SurveyOverview />);
  expect(screen.getByText('아직 정리하지 않았습니다.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '정리하기' }));
  expect(rebuild).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: '정리하기' })).toHaveAttribute('aria-disabled', 'true');
  done({ items: [], topics: [], generatedAt: '2026-11-29T10:00:00+09:00' });
  await waitFor(() =>
    expect(screen.getByRole('button', { name: '다시 정리' })).toBeInTheDocument(),
  );
});

test('저장된 종합은 요약과 출처 행사 이름을 보인다', () => {
  data.overview = {
    items: [{ keyword: '시간', summary: '질의응답 시간을 늘려 달라는 의견', eventIds: ['a', 'b'] }],
    topics: [{ keyword: '실습', summary: '직접 해 보는 순서', eventIds: ['b'] }],
    generatedAt: '2026-11-29T10:00:00+09:00',
  };
  render(<SurveyOverview />);
  expect(screen.getByText('질의응답 시간을 늘려 달라는 의견')).toBeInTheDocument();
  expect(screen.getByText('첫 행사, 두번째 행사')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '다시 정리' })).toBeInTheDocument();
});

test('정리 실패는 오류 문구를 보인다', async () => {
  rebuild.mockRejectedValue(new Error('종합을 만들지 못했습니다'));
  render(<SurveyOverview />);
  await userEvent.click(screen.getByRole('button', { name: '정리하기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('종합을 만들지 못했습니다');
});
