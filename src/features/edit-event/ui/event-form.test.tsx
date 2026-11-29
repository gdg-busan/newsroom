import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent, PUBLIC_FIELD_KEYS, PUBLIC_FIELD_LABELS } from '@/entities/event';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { countConfirmed } from '../model/count-confirmed';
import { EventForm } from './event-form';

const ops = { budget: '', contacts: '', notes: '' };

afterEach(cleanup);

type FormProps = ComponentProps<typeof EventForm>;
const ui = (props: FormProps) => (
  <SaveGroup>
    <EventForm {...props} />
    <SaveBar />
  </SaveGroup>
);
function setup(props: Partial<FormProps> = {}) {
  const onSave = vi.fn<FormProps['onSave']>(async () => undefined);
  const all: FormProps = { section: 'overview', event: makeEvent(), ops, onSave, ...props };
  const view = render(ui(all));
  return {
    onSave: all.onSave as typeof onSave,
    rerender: (p: Partial<FormProps>) => view.rerender(ui({ ...all, ...p })),
  };
}
const saveBar = () => userEvent.click(screen.getByRole('button', { name: '저장' }));

test('모든 공개 정보 입력에 이름이 있고 체크박스는 없다', () => {
  setup();
  for (const key of PUBLIC_FIELD_KEYS) {
    expect(screen.getByLabelText(PUBLIC_FIELD_LABELS[key])).toBeInTheDocument();
  }
  expect(screen.queryAllByRole('checkbox')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: '개요 저장' })).toBeNull();
});

test('개요는 기본 정보·공개 정보·행사 목적 패널로 나뉜다', () => {
  setup();
  for (const name of ['기본 정보', '공개 정보', '행사 목적'])
    expect(screen.getByRole('region', { name })).toBeInTheDocument();
  expect(screen.getByText('확정한 항목만 SNS 글에 씁니다.')).toBeInTheDocument();
  expect(screen.getByText('운영진만 봅니다. SNS 글에는 쓰지 않습니다.')).toBeInTheDocument();
});

test('미확정 필드는 「미확정」을 입력에 연결하고, 「확정」을 누르고 저장하면 확정으로 저장한다', async () => {
  const { onSave } = setup({ event: makeEvent({ signupOpens: { value: '2026-11-01' } }) });
  const input = screen.getByLabelText('신청 시작일');
  const describedBy = (input.getAttribute('aria-describedby') ?? '').split(' ');
  const tag = describedBy
    .map((id) => document.getElementById(id))
    .find((el) => el?.textContent === '미확정');
  expect(tag).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: '신청 시작일 확정' }));
  expect(screen.getByRole('button', { name: '신청 시작일 확정 취소' })).toBeInTheDocument();
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].public?.signupOpens).toEqual({
    value: '2026-11-01',
    confirmed: true,
  });
});

test('확정 필드의 「확정 취소」는 보조색 ghost 버튼이고 누르면 미확정으로 저장한다', async () => {
  const { onSave } = setup({ event: makeEvent({ name: { value: '예시 행사', confirmed: true } }) });
  const undo = screen.getByRole('button', { name: '행사명 확정 취소' });
  expect(undo).toHaveAttribute('data-variant', 'ghost');
  expect(undo.className).toContain('text-muted');
  expect(screen.queryByRole('button', { name: '행사명 확정' })).toBeNull();
  await userEvent.click(undo);
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].public?.name).toEqual({ value: '예시 행사', confirmed: false });
});

test('머리에 확정 수를 보이고, 「채운 항목 모두 확정」은 값이 있는 미확정 필드만 확정한다', async () => {
  const confirmed = { value: '값', confirmed: true };
  const event = makeEvent({
    name: confirmed,
    date: { value: '2026-12-12', confirmed: true },
    startTime: { value: '14:00', confirmed: true },
    venue: confirmed,
    topic: confirmed,
    goals: confirmed,
    audience: confirmed,
    capacity: { value: '50' },
    program: { value: '발표 두 개' },
  });
  const { onSave } = setup({ event });
  expect(screen.getByText('확정 7 / 13')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '채운 항목 모두 확정' }));
  expect(screen.getByText('확정 9 / 13')).toBeInTheDocument();
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  const pub = onSave.mock.calls[0][0].public;
  expect(pub?.capacity).toEqual({ value: '50', confirmed: true });
  expect(pub?.program).toEqual({ value: '발표 두 개', confirmed: true });
  expect(pub?.speakers).toEqual({ value: '', confirmed: false });
  expect(pub?.signupUrl).toEqual({ value: '', confirmed: false });
});

test('countConfirmed는 확정 수와 전체 수를 센다', () => {
  expect(
    countConfirmed(makeEvent({ name: { confirmed: true }, venue: { confirmed: true } }).public),
  ).toEqual({
    confirmed: 2,
    total: 13,
  });
});

test('날짜는 날짜 입력, 시작 시각은 5분 단위 시각 입력이다', () => {
  setup();
  for (const label of ['날짜', '신청 시작일', '신청 마감일'])
    expect(screen.getByLabelText(label)).toHaveAttribute('type', 'date');
  const time = screen.getByLabelText('시작 시각');
  expect(time).toHaveAttribute('type', 'time');
  expect(time).toHaveAttribute('step', '300');
});

test('형식이 다른 저장값은 안내하고, 건드리지 않으면 원래 값을 그대로 저장한다', async () => {
  const { onSave } = setup({
    event: makeEvent({
      date: { value: '2026.12.12', confirmed: true },
      startTime: { value: '오후 2시' },
    }),
  });
  expect(
    screen.getByText('저장된 값 「2026.12.12」은 형식이 달라 비어 보입니다. 다시 입력해 주세요'),
  ).toBeInTheDocument();
  expect(
    screen.getByText('저장된 값 「오후 2시」은 형식이 달라 비어 보입니다. 다시 입력해 주세요'),
  ).toBeInTheDocument();
  expect(screen.getByLabelText('날짜')).toHaveValue('');
  await userEvent.type(screen.getByLabelText('장소'), '예시홀');
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  const pub = onSave.mock.calls[0][0].public;
  expect(pub?.date).toEqual({ value: '2026.12.12', confirmed: true });
  expect(pub?.startTime).toEqual({ value: '오후 2시', confirmed: false });
  expect(pub?.venue.value).toBe('예시홀');
});

test('형식이 다른 저장값을 다시 입력하면 새 값으로 저장한다', async () => {
  const { onSave } = setup({ event: makeEvent({ startTime: { value: '오후 2시' } }) });
  await userEvent.type(screen.getByLabelText('시작 시각'), '14:00');
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].public?.startTime.value).toBe('14:00');
});

test('운영 정보 패널은 SNS 글에 쓰지 않는다고 안내한다', () => {
  setup({ section: 'ops' });
  expect(screen.getByRole('heading', { name: '운영 정보' })).toBeInTheDocument();
  expect(screen.getByText('SNS 글에 쓰지 않습니다')).toBeInTheDocument();
});

test('신청 링크가 https://로 시작하지 않으면 오류를 연결하고 저장하지 않는다', async () => {
  const { onSave } = setup();
  const input = screen.getByLabelText('신청 링크');
  await userEvent.type(input, 'http://example.com');
  await saveBar();
  const message = await screen.findByText('신청 링크는 https://로 시작해야 합니다');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input.getAttribute('aria-describedby')).toContain(message.id);
  expect(onSave).not.toHaveBeenCalled();
  expect(screen.queryByText('저장했습니다')).toBeNull();
});

test('입력한 값으로 개요 값만 저장하고, 저장 뒤에는 저장 바에 「저장했습니다」가 보인다', async () => {
  const { onSave } = setup();
  await userEvent.type(screen.getByLabelText('장소'), '엘리스랩');
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  const [next] = onSave.mock.calls[0];
  expect(next.public?.venue).toEqual({ value: '엘리스랩', confirmed: false });
  // 개요 저장은 개요 값만 돌려준다. 회고·운영 정보는 다른 구역이 저장한다.
  expect(Object.keys(next).sort()).toEqual(['cardTheme', 'color', 'public', 'purpose', 'title']);
  expect(await screen.findByRole('status')).toHaveTextContent('저장했습니다');
  expect(screen.queryByText('저장하지 않은 변경이 있습니다')).toBeNull();
});

test('onSave가 돌려준 안내는 저장 바 상태 문구로 보인다', async () => {
  setup({ onSave: vi.fn(async () => '게시글 1건이 재확인 필요로 바뀌었습니다') });
  await userEvent.type(screen.getByLabelText('장소'), '예시홀');
  await saveBar();
  expect(await screen.findByRole('status')).toHaveTextContent(
    '게시글 1건이 재확인 필요로 바뀌었습니다',
  );
});

test('「되돌리기」는 바꾼 값을 처음 값으로 돌린다', async () => {
  setup({ event: makeEvent({ venue: { value: '예시홀' } }) });
  await userEvent.type(screen.getByLabelText('장소'), ' 2층');
  await userEvent.click(screen.getByRole('button', { name: '되돌리기' }));
  expect(screen.getByLabelText('장소')).toHaveValue('예시홀');
  expect(screen.queryByRole('button', { name: '저장' })).toBeNull();
});

test('「회고」는 다른 구역의 값이 비어 있어도 회고와 만족도 요약만 저장한다', async () => {
  const { onSave } = setup({ section: 'retro', event: makeEvent({}, { title: '' }) });
  expect(screen.queryByLabelText('행사 제목')).toBeNull();
  await userEvent.type(screen.getByLabelText('회고'), '좋았다');
  await userEvent.type(screen.getByLabelText('구글 포토 앨범 링크'), 'https://photos.app.goo.gl/x');
  await userEvent.type(screen.getByLabelText('설문 시트 링크'), 'https://docs.google.com/s/1');
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0]).toEqual({
    retro: '좋았다',
    surveySummary: '',
    review: { albumUrl: 'https://photos.app.goo.gl/x', sheetUrl: 'https://docs.google.com/s/1' },
  });
});

test('「운영」은 운영 정보만 저장한다', async () => {
  const { onSave } = setup({ section: 'ops' });
  await userEvent.type(screen.getByLabelText('예산'), '10만 원');
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0]).toEqual({ ops: { ...ops, budget: '10만 원' } });
});

test('행사 색을 글자 라벨이 있는 라디오로 고르고 저장한다', async () => {
  const { onSave } = setup();
  expect(screen.getByRole('group', { name: '행사 색' })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '파랑' })).toBeChecked();
  for (const name of ['초록', '노랑', '빨강'])
    expect(screen.getByRole('radio', { name })).not.toBeChecked();
  await userEvent.click(screen.getByRole('radio', { name: '노랑' }));
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].color).toBe('yellow');
});

test('카드 테마를 라디오로 고르고 저장한다', async () => {
  const { onSave } = setup();
  expect(screen.getByRole('group', { name: '카드 테마' })).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Build with AI' })).toBeChecked();
  await userEvent.click(screen.getByRole('radio', { name: 'DevFest' }));
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].cardTheme).toBe('devfest');
});

test('가져온 제안을 폼에 병합해도 저장하지 않은 다른 입력과 확정 여부는 그대로다', async () => {
  const event = makeEvent({ name: { value: '옛 이름', confirmed: true } });
  const { onSave, rerender } = setup({ event });
  await userEvent.type(screen.getByLabelText('장소'), '직접 쓴 장소');
  rerender({ applyValues: { seq: 1, values: { name: '새 이름' } } });
  await waitFor(() => expect(screen.getByLabelText('행사명')).toHaveValue('새 이름'));
  expect(screen.getByLabelText('장소')).toHaveValue('직접 쓴 장소');
  expect(screen.getByRole('button', { name: '행사명 확정 취소' })).toBeInTheDocument();
  expect(onSave).not.toHaveBeenCalled();
  await saveBar();
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.calls[0][0].public?.name).toEqual({ value: '새 이름', confirmed: true });
});

test('제안을 채운 뒤 onApplied(seq)로 알려 부모가 한 번만 쓰게 한다', async () => {
  const onApplied = vi.fn();
  setup({ applyValues: { seq: 3, values: { venue: '예시홀' } }, onApplied });
  await waitFor(() => expect(screen.getByLabelText('장소')).toHaveValue('예시홀'));
  expect(onApplied).toHaveBeenCalledTimes(1);
  expect(onApplied).toHaveBeenCalledWith(3);
});
