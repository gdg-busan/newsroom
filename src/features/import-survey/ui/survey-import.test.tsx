import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makeSurvey, type SurveyColumn } from '@/entities/survey';

const classifySurveyRequest = vi.fn();
const saveSurveyRequest = vi.fn();
const rebuildThemesRequest = vi.fn();
let canReadSheets = true;

vi.mock('../api/survey-client', () => ({
  classifySurveyRequest: (...a: unknown[]) => classifySurveyRequest(...a),
  saveSurveyRequest: (...a: unknown[]) => saveSurveyRequest(...a),
  rebuildThemesRequest: (...a: unknown[]) => rebuildThemesRequest(...a),
}));
vi.mock('@/shared/lib/google', () => ({
  useGoogleConnection: () => ({
    data: { connected: true, accountEmail: 'a@example.com', needsReauth: false, canReadSheets },
  }),
}));

import { SurveyImport } from './survey-import';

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

const columns: SurveyColumn[] = [
  { header: '타임스탬프', kind: 'exclude', category: 'other' },
  { header: '전반 만족도', kind: 'scale', category: 'overall', scale: { '매우 만족': 5, 보통: 3 } },
  { header: '다시 참여하시겠어요?', kind: 'choice', category: 'revisit', positiveValues: ['예'] },
  { header: '좋았던 점', kind: 'text', category: 'good' },
];

beforeEach(() => {
  canReadSheets = true;
  classifySurveyRequest.mockResolvedValue({ sheetTitle: '가짜 응답 시트', columns });
  saveSurveyRequest.mockResolvedValue({ responseCount: 60 });
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

function setup(props: Partial<Parameters<typeof SurveyImport>[0]> = {}) {
  const onApplySummary = vi.fn();
  const user = userEvent.setup();
  render(
    <SurveyImport
      eventId="e1"
      sheetUrl="https://docs.google.com/spreadsheets/d/fake/edit"
      survey={null}
      onApplySummary={onApplySummary}
      {...props}
    />,
  );
  return { user, onApplySummary };
}

const fetchTable = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: '응답 가져오기' }));
  return screen.findByRole('table');
};

test('「응답 가져오기」로 분류 표를 보이고 강제 제외 열은 개인정보로 잠근다', async () => {
  const { user } = setup();
  const table = await fetchTable(user);
  expect(classifySurveyRequest).toHaveBeenCalledWith(
    'e1',
    'https://docs.google.com/spreadsheets/d/fake/edit',
  );
  for (const h of ['열 제목', '종류', '공통 항목'])
    expect(within(table).getByRole('columnheader', { name: h })).toBeInTheDocument();
  const row = screen.getByRole('row', { name: /타임스탬프/ });
  expect(within(row).getByText('개인정보')).toBeInTheDocument();
  expect(within(row).getByRole('combobox', { name: /종류/ })).toBeDisabled();
  expect(screen.getByRole('combobox', { name: /전반 만족도 종류/ })).toHaveTextContent('점수');
  expect(screen.getByRole('combobox', { name: /전반 만족도 종류/ })).toBeEnabled();
});

test('고친 종류와 점수·긍정 값이 저장 본문에 들어가고 응답 값 건수를 안내한다', async () => {
  const { user } = setup();
  await fetchTable(user);
  await user.click(screen.getByRole('combobox', { name: /좋았던 점 종류/ }));
  await user.click(screen.getByRole('option', { name: '제외' }));
  await user.click(screen.getByRole('button', { name: /전반 만족도 점수 대응 펼치기/ }));
  const score = screen.getByLabelText('보통 점수');
  await user.clear(score);
  await user.type(score, '4');
  await user.click(screen.getByRole('button', { name: /다시 참여하시겠어요\? 긍정 값 펼치기/ }));
  await user.click(screen.getByRole('checkbox', { name: '예' }));
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(() => expect(saveSurveyRequest).toHaveBeenCalledOnce());
  const [eventId, body] = saveSurveyRequest.mock.calls[0];
  expect(eventId).toBe('e1');
  expect(body.columns[3].kind).toBe('exclude');
  expect(body.columns[1].scale).toEqual({ '매우 만족': 5, 보통: 4 });
  expect(body.columns[2].positiveValues).toEqual([]);
  expect(await screen.findByText('응답 60건을 가져왔습니다.')).toBeInTheDocument();
  expect(screen.queryByRole('table')).toBeNull();
});

test('저장이 409면 서버 문구를 alert로 보이고 표를 유지한다', async () => {
  saveSurveyRequest.mockRejectedValue(new Error('분류가 바뀌었습니다. 다시 가져와 주세요.'));
  const { user } = setup();
  await fetchTable(user);
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '분류가 바뀌었습니다. 다시 가져와 주세요.',
  );
  expect(screen.getByRole('table')).toBeInTheDocument();
});

test('시트 읽기 권한이 없으면 버튼이 막히고 안내한다', () => {
  canReadSheets = false;
  setup();
  expect(screen.getByRole('button', { name: '응답 가져오기' })).toBeDisabled();
  expect(
    screen.getByText('시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.'),
  ).toBeInTheDocument();
});

test('요약이 있으면 「만족도 요약에 넣기」가 요약 글을 넘기고, 「요약 다시 만들기」는 다시 요청한다', async () => {
  const themes = {
    good: [{ keyword: '발표', summary: '발표가 좋았다', count: 3 }],
    improve: [],
    topics: [],
    insights: ['시간을 늘린다'],
  };
  const { user, onApplySummary } = setup({ survey: makeSurvey({ themes }) });
  await user.click(screen.getByRole('button', { name: '만족도 요약에 넣기' }));
  expect(onApplySummary).toHaveBeenCalledWith(expect.stringContaining('발표: 발표가 좋았다 (3명)'));
  rebuildThemesRequest.mockResolvedValue({ ...themes, insights: ['새 시사점'] });
  await user.click(screen.getByRole('button', { name: '요약 다시 만들기' }));
  expect(rebuildThemesRequest).toHaveBeenCalledWith('e1');
  await user.click(screen.getByRole('button', { name: '만족도 요약에 넣기' }));
  expect(onApplySummary).toHaveBeenLastCalledWith(expect.stringContaining('새 시사점'));
});
