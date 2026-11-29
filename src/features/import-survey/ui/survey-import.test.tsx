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
  const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());
  const user = userEvent.setup();
  // 실제 화면에서는 폼 안에 들어가므로 같은 조건으로 그린다.
  const ui = (p: Partial<Parameters<typeof SurveyImport>[0]>) => (
    <form onSubmit={onSubmit}>
      <SurveyImport
        eventId="e1"
        sheetUrl="https://docs.google.com/spreadsheets/d/fake/edit"
        survey={null}
        onApplySummary={onApplySummary}
        {...p}
      />
    </form>
  );
  const { rerender } = render(ui(props));
  return {
    user,
    onApplySummary,
    onSubmit,
    rerender: (p: Parameters<typeof SurveyImport>[0]) => rerender(ui(p)),
  };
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

test('점수 칸을 비우면 0이 아니라 그 대응을 빼고 저장하며 칸은 남는다', async () => {
  const { user } = setup();
  await fetchTable(user);
  await user.click(screen.getByRole('button', { name: /전반 만족도 점수 대응 펼치기/ }));
  await user.clear(screen.getByLabelText('보통 점수'));
  expect(screen.getByLabelText('보통 점수')).toHaveValue(null);
  await user.click(screen.getByRole('button', { name: '저장' }));
  await waitFor(() => expect(saveSurveyRequest).toHaveBeenCalledOnce());
  expect(saveSurveyRequest.mock.calls[0][1].columns[1].scale).toEqual({ '매우 만족': 5 });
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

test('입력칸에서 Enter를 눌러도 폼이 제출되지 않고, 긍정 값 추가 칸의 Enter는 값을 더한다', async () => {
  const { user, onSubmit } = setup();
  await fetchTable(user);
  await user.click(screen.getByRole('button', { name: /다시 참여하시겠어요\? 긍정 값 펼치기/ }));
  await user.type(screen.getByLabelText('긍정 값 추가'), '네{Enter}');
  expect(screen.getByRole('checkbox', { name: '네' })).toBeChecked();
  await user.click(screen.getByRole('button', { name: /전반 만족도 점수 대응 펼치기/ }));
  await user.type(screen.getByLabelText('보통 점수'), '{Enter}');
  expect(onSubmit).not.toHaveBeenCalled();
});

test('알림·상태 영역은 비어 있을 때 간격을 만들지 않는다', () => {
  setup();
  const grid = screen.getByRole('button', { name: '응답 가져오기' }).closest('.gap-4');
  for (const el of Array.from(grid?.children ?? []))
    expect(el.matches('[role="alert"], [role="status"]')).toBe(false);
});

test('펼치기 버튼은 aria-label 없이 보이는 글자 앞에 열 제목을 sr-only로 붙인다', async () => {
  const { user } = setup();
  await fetchTable(user);
  const btn = screen.getByRole('button', { name: '전반 만족도 점수 대응 펼치기' });
  expect(btn).not.toHaveAttribute('aria-label');
  expect(btn.querySelector('.sr-only')).toHaveTextContent('전반 만족도');
});

test('저장은 분류한 시트 링크로 보낸다(그 뒤 링크 입력이 바뀌어도)', async () => {
  const { user, rerender } = setup();
  await fetchTable(user);
  rerender({
    eventId: 'e1',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/other/edit',
    survey: null,
    onApplySummary: vi.fn(),
  });
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(saveSurveyRequest.mock.calls[0][1].sheetUrl).toBe(
    'https://docs.google.com/spreadsheets/d/fake/edit',
  );
});

test('시트 링크가 비어 있으면 가져오는 방법을 안내한다', () => {
  setup({ sheetUrl: '' });
  expect(
    screen.getByText('설문 시트 링크를 넣고 「응답 가져오기」를 누릅니다.'),
  ).toBeInTheDocument();
});
