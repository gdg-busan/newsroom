import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeSurvey, type Survey } from '@/entities/survey';

const data = vi.hoisted(() => ({ survey: null as unknown }));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: () => ({ isPending: false, isError: false, data: data.survey }),
}));

import { EventSurveyDashboard } from './event-survey-dashboard';

afterEach(cleanup);

const full = (): Survey =>
  makeSurvey({
    columns: [
      { header: '전반 만족도', kind: 'scale', category: 'overall' },
      { header: '세션 내용', kind: 'scale', category: 'content' },
      { header: '도움이 되었나요', kind: 'scale', category: 'usefulness' },
      { header: '이해도', kind: 'scale', category: 'difficulty' },
      { header: '운영 [다과]', kind: 'scale', category: 'ops', opsLabel: '다과' },
      {
        header: '다시 참여하시겠어요?',
        kind: 'choice',
        category: 'revisit',
        positiveValues: ['예'],
      },
      { header: '좋았던 점', kind: 'text', category: 'good' },
    ],
    responses: [
      { '0': 5, '1': 5, '2': 5, '3': 3, '4': 4, '5': '예', '6': '발표가 좋았습니다' },
      { '0': 5, '1': 4, '2': 4, '3': 3, '4': 5, '5': '예' },
      { '0': 5, '1': 3, '2': 4, '3': 2, '4': 3, '5': '아니오', '6': '간식이 맛있었습니다' },
      { '0': 4, '1': 3, '2': 3, '3': 4, '4': 3, '5': '예' },
    ],
    themes: {
      good: [{ keyword: '발표', summary: '발표 내용이 좋았다는 의견', count: 2 }],
      improve: [{ keyword: '시간', summary: '시간이 부족했다는 의견', count: 1 }],
      topics: [],
      insights: ['다과를 늘리면 좋겠습니다'],
    },
  });

test('설문이 없으면 빈 상태를 보인다', () => {
  data.survey = null;
  render(<EventSurveyDashboard eventId="e1" />);
  expect(screen.getByText('아직 가져온 설문이 없습니다.')).toBeInTheDocument();
});

test('머리 줄과 핵심 숫자 네 칸', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  expect(screen.getByText('응답 4명 · 2026-11-29 가져옴')).toBeInTheDocument();
  const tile = (label: string) => screen.getByText(label).parentElement as HTMLElement;
  expect(within(tile('응답 수')).getByText('4')).toBeInTheDocument();
  expect(within(tile('전반 만족도')).getByText('4.75 / 5')).toBeInTheDocument();
  expect(within(tile('도움 긍정률')).getByText('75.0%')).toBeInTheDocument();
  expect(within(tile('재참여 의향')).getByText('75.0%')).toBeInTheDocument();
});

test('없는 항목의 핵심 숫자는 「문항 없음」이다', () => {
  data.survey = makeSurvey();
  render(<EventSurveyDashboard eventId="e1" />);
  const tile = screen.getByText('도움 긍정률').parentElement as HTMLElement;
  expect(within(tile).getByText('문항 없음')).toBeInTheDocument();
});

test('세션 항목은 누적 막대와 긍정률을 보인다', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  const row = screen.getByText('세션 내용').closest('li') as HTMLElement;
  expect(
    within(row).getByRole('img', { name: '매우 긍정 1명, 긍정 1명, 보통 이하 2명' }),
  ).toBeInTheDocument();
  expect(within(row).getByText('50.0%')).toBeInTheDocument();
});

test('이해도는 값별 분포 막대만 있고 긍정률은 「—」이다', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  const row = screen.getByText('이해도', { selector: 'span' }).closest('li') as HTMLElement;
  expect(within(row).getByRole('img', { name: '2점 1명, 3점 2명, 4점 1명' })).toBeInTheDocument();
  expect(within(row).getByText('—')).toBeInTheDocument();
});

test('운영 세부는 opsLabel로 보인다', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  expect(screen.getByText('다과')).toBeInTheDocument();
});

test('주관식 요약 네 묶음과 접힌 원문', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  for (const h of ['우수 평가', '개선 요청', '희망 주제', '운영 시사점'])
    expect(screen.getByRole('heading', { name: h })).toBeInTheDocument();
  expect(screen.getByText('발표 내용이 좋았다는 의견')).toBeInTheDocument();
  expect(screen.getByText('응답 2건')).toBeInTheDocument();
  expect(screen.getByText('다과를 늘리면 좋겠습니다')).toBeInTheDocument();
  const details = screen.getByText('발표가 좋았습니다').closest('details');
  expect(details).not.toHaveAttribute('open');
  expect(screen.queryByText('일부 주관식 답은 길어서 잘라 저장했습니다.')).toBeNull();
});

test('잘린 답이 있으면 안내한다', () => {
  data.survey = { ...full(), truncated: true };
  render(<EventSurveyDashboard eventId="e1" />);
  expect(screen.getByText('일부 주관식 답은 길어서 잘라 저장했습니다.')).toBeInTheDocument();
});

test('제목 단계가 건너뛰지 않는다(h3 아래 h4)', () => {
  data.survey = full();
  render(<EventSurveyDashboard eventId="e1" />);
  for (const h of ['세션 항목', '운영 세부', '이해도 분포', '주관식 요약'])
    expect(screen.getByRole('heading', { name: h, level: 3 })).toBeInTheDocument();
  for (const h of ['우수 평가', '운영 시사점'])
    expect(screen.getByRole('heading', { name: h, level: 4 })).toBeInTheDocument();
});
