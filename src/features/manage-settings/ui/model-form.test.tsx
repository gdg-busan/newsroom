import { cleanup, render as rtlRender, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { ModelInfo } from '@/shared/lib/claude';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { ModelForm } from './model-form';

afterEach(cleanup);

const render = (ui: React.ReactElement) =>
  rtlRender(
    <SaveGroup>
      {ui}
      <SaveBar />
    </SaveGroup>,
  );

const all = { extract: true, eventPost: true, news: true, revise: true, survey: true };
const model = (id: string, displayName: string, over: Partial<ModelInfo> = {}): ModelInfo => ({
  id,
  displayName,
  createdAt: '2026-11-01T00:00:00Z',
  eligible: all,
  efforts: ['medium', 'high'],
  priceKnown: true,
  ...over,
});
const MODELS = [
  model('claude-opus-5-5', 'Claude Opus 5.5'),
  model('claude-sonnet-5-5', 'Claude Sonnet 5.5'),
  model('claude-text-6', 'Claude Text 6', {
    eligible: { ...all, eventPost: false },
    priceKnown: false,
  }),
];
const list = { models: MODELS, fetchedAt: '2026-11-29T00:00:00Z', stale: false };
const none = { default: null, byKind: {} };
const options = (label: string) =>
  within(screen.getByLabelText(label))
    .getAllByRole('option')
    .map((o) => o.textContent);

test('기본 모델과 작업 종류 5개를 고르고, 작업 종류의 첫 선택지는 「기본 모델 따름」이다', () => {
  render(<ModelForm stored={none} list={list} listFailed={false} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 3, name: 'Claude 모델' })).toBeInTheDocument();
  expect(screen.getByLabelText('기본 모델')).toHaveValue('claude-opus-5-5');
  for (const k of ['회의 정리', '행사 글', '소식 글', '글 수정', '설문 요약']) {
    expect(screen.getByLabelText(k)).toHaveValue('');
    expect(options(k)[0]).toBe('기본 모델 따름');
  }
  // 가격을 모르는 모델에는 「가격 미확인」을 붙인다. 이미지 입력이 없는 모델은 행사 글에 없다.
  expect(options('소식 글')).toEqual([
    '기본 모델 따름',
    'Claude Opus 5.5',
    'Claude Sonnet 5.5',
    'Claude Text 6 (가격 미확인)',
  ]);
  expect(options('행사 글')).toEqual(['기본 모델 따름', 'Claude Opus 5.5', 'Claude Sonnet 5.5']);
  // 기본 모델은 모든 작업에 쓰일 수 있어야 한다.
  expect(options('기본 모델')).toEqual(['Claude Opus 5.5', 'Claude Sonnet 5.5']);
  expect(screen.queryByText(/새로 받지 못했습니다/)).not.toBeInTheDocument();
});

test('바꾼 값을 저장 바로 저장하고, 「기본 모델 따름」으로 돌린 작업은 빠진다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(
    <ModelForm
      stored={{ default: null, byKind: { revise: 'claude-sonnet-5-5' } }}
      list={list}
      listFailed={false}
      onSave={onSave}
    />,
  );
  expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument();
  await user.selectOptions(screen.getByLabelText('소식 글'), 'claude-text-6');
  await user.selectOptions(screen.getByLabelText('글 수정'), '');
  await user.click(screen.getByRole('button', { name: '저장' }));
  // 기본 모델을 건드리지 않았으면 null 그대로 둔다(기본값이 바뀌면 따라간다).
  expect(onSave).toHaveBeenCalledWith({ default: null, byKind: { news: 'claude-text-6' } });
  expect(await screen.findByText('저장했습니다')).toBeInTheDocument();
});

test('기본 모델을 바꾸면 그 id를 저장한다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<ModelForm stored={none} list={list} listFailed={false} onSave={onSave} />);
  await user.selectOptions(screen.getByLabelText('기본 모델'), 'claude-sonnet-5-5');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith({ default: 'claude-sonnet-5-5', byKind: {} });
});

test('고른 모델이 목록에 없으면 그대로 보이고 기본 모델로 부른다고 알린다', () => {
  render(
    <ModelForm
      stored={{ default: null, byKind: { eventPost: 'claude-gone-4', survey: 'claude-text-6' } }}
      list={list}
      listFailed={false}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('행사 글')).toHaveValue('claude-gone-4');
  expect(screen.getByLabelText('행사 글')).toHaveAccessibleDescription(
    '선택한 모델을 더 쓸 수 없습니다. 기본 모델로 부릅니다.',
  );
  expect(screen.getByLabelText('설문 요약')).not.toHaveAccessibleDescription();
  expect(
    screen.getAllByText('선택한 모델을 더 쓸 수 없습니다. 기본 모델로 부릅니다.'),
  ).toHaveLength(1);
});

test('기본 모델이 목록에 없으면 claude-opus-5-5로 부른다고 알린다', () => {
  render(
    <ModelForm
      stored={{ default: 'claude-gone-4', byKind: {} }}
      list={list}
      listFailed={false}
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('기본 모델')).toHaveAccessibleDescription(
    '선택한 모델을 더 쓸 수 없습니다. claude-opus-5-5로 부릅니다.',
  );
});

test('기본 모델을 claude-opus-5-5로 고르면 null로 저장해 기본값을 따른다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(
    <ModelForm
      stored={{ default: 'claude-sonnet-5-5', byKind: {} }}
      list={list}
      listFailed={false}
      onSave={onSave}
    />,
  );
  await user.selectOptions(screen.getByLabelText('기본 모델'), 'claude-opus-5-5');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith({ default: null, byKind: {} });
});

test.each([
  ['stale', { list: { ...list, stale: true }, listFailed: false }],
  ['요청 실패', { list: undefined, listFailed: true }],
])('목록이 %s이면 저장된 목록을 보여 준다고 알린다', (_, props) => {
  render(
    <ModelForm stored={{ default: 'claude-sonnet-5-5', byKind: {} }} onSave={vi.fn()} {...props} />,
  );
  expect(
    screen.getByText('모델 목록을 새로 받지 못했습니다. 저장된 목록을 보여 줍니다.'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('기본 모델')).toHaveValue('claude-sonnet-5-5');
});

test('요청이 실패해 목록이 없으면 고른 모델을 「더 쓸 수 없다」고 단정하지 않는다', () => {
  render(
    <ModelForm
      stored={{ default: null, byKind: { news: 'claude-sonnet-5-5' } }}
      list={undefined}
      listFailed
      onSave={vi.fn()}
    />,
  );
  expect(screen.getByLabelText('소식 글')).toHaveValue('claude-sonnet-5-5');
  expect(screen.queryByText(/더 쓸 수 없습니다/)).not.toBeInTheDocument();
});
