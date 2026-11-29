import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makeEvent, PUBLIC_FIELD_KEYS, PUBLIC_FIELD_LABELS } from '@/entities/event';
import { EventForm } from './event-form';

const ops = { budget: '', contacts: '', notes: '' };

afterEach(cleanup);

test('모든 공개 정보 입력과 공개 확정 체크박스에 이름이 있다', () => {
  render(<EventForm section="overview" event={makeEvent()} ops={ops} onSave={vi.fn()} />);
  for (const key of PUBLIC_FIELD_KEYS) {
    const label = PUBLIC_FIELD_LABELS[key];
    expect(screen.getByLabelText(label)).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: `${label} 공개 확정` })).toBeInTheDocument();
  }
});

test('운영 정보 영역은 SNS 글에 쓰지 않는다고 안내한다', () => {
  render(<EventForm section="ops" event={makeEvent()} ops={ops} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { name: '운영 정보' })).toBeInTheDocument();
  expect(screen.getByText('SNS 글에 쓰지 않습니다')).toBeInTheDocument();
});

test('신청 링크가 https://로 시작하지 않으면 오류를 연결하고 저장하지 않는다', async () => {
  const onSave = vi.fn();
  render(<EventForm section="overview" event={makeEvent()} ops={ops} onSave={onSave} />);
  const input = screen.getByLabelText('신청 링크');
  await userEvent.type(input, 'http://example.com');
  await userEvent.click(screen.getByRole('button', { name: '개요 저장' }));
  const message = await screen.findByText('신청 링크는 https://로 시작해야 합니다');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(input.getAttribute('aria-describedby')).toContain(message.id);
  expect(onSave).not.toHaveBeenCalled();
});

test('입력한 값과 확정 여부로 저장한다', async () => {
  const onSave = vi.fn();
  render(<EventForm section="overview" event={makeEvent()} ops={ops} onSave={onSave} />);
  await userEvent.type(screen.getByLabelText('장소'), '엘리스랩');
  await userEvent.click(screen.getByRole('checkbox', { name: '장소 공개 확정' }));
  await userEvent.click(screen.getByRole('button', { name: '개요 저장' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  const [next] = onSave.mock.calls[0];
  expect(next.public.venue).toEqual({ value: '엘리스랩', confirmed: true });
  // 개요 저장은 개요 값만 돌려준다. 회고·운영 정보는 다른 구역이 저장한다.
  expect(Object.keys(next).sort()).toEqual(['color', 'public', 'purpose', 'title']);
});

test('「회고」는 다른 구역의 값이 비어 있어도 회고와 만족도 요약만 저장한다', async () => {
  const onSave = vi.fn();
  render(
    <EventForm section="retro" event={makeEvent({}, { title: '' })} ops={ops} onSave={onSave} />,
  );
  expect(screen.queryByLabelText('행사 제목')).toBeNull();
  await userEvent.type(screen.getByLabelText('회고'), '좋았다');
  await userEvent.type(screen.getByLabelText('구글 포토 앨범 링크'), 'https://photos.app.goo.gl/x');
  await userEvent.type(screen.getByLabelText('설문 시트 링크'), 'https://docs.google.com/s/1');
  await userEvent.click(screen.getByRole('button', { name: '후기 재료 저장' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0]).toEqual({
    retro: '좋았다',
    surveySummary: '',
    review: { albumUrl: 'https://photos.app.goo.gl/x', sheetUrl: 'https://docs.google.com/s/1' },
  });
});

test('「운영」은 운영 정보만 저장한다', async () => {
  const onSave = vi.fn();
  render(<EventForm section="ops" event={makeEvent()} ops={ops} onSave={onSave} />);
  await userEvent.type(screen.getByLabelText('예산'), '10만 원');
  await userEvent.click(screen.getByRole('button', { name: '운영 정보 저장' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0]).toEqual({ ops: { ...ops, budget: '10만 원' } });
});

test('행사 색을 글자 라벨이 있는 라디오로 고르고 저장한다', async () => {
  const onSave = vi.fn();
  render(<EventForm section="overview" event={makeEvent()} ops={ops} onSave={onSave} />);
  const group = screen.getByRole('group', { name: '행사 색' });
  expect(group).toBeInTheDocument();
  expect(screen.getByRole('radio', { name: '파랑' })).toBeChecked();
  for (const name of ['초록', '노랑', '빨강'])
    expect(screen.getByRole('radio', { name })).not.toBeChecked();
  await userEvent.click(screen.getByRole('radio', { name: '노랑' }));
  await userEvent.click(screen.getByRole('button', { name: '개요 저장' }));
  await waitFor(() => expect(onSave).toHaveBeenCalledOnce());
  expect(onSave.mock.calls[0][0].color).toBe('yellow');
});

test('저장 안내는 저장 버튼 옆의 숨기지 않은 알림 영역에 나온다', () => {
  const { rerender } = render(
    <EventForm section="overview" event={makeEvent()} ops={ops} onSave={vi.fn()} />,
  );
  const region = screen.getByRole('status');
  expect(region).toBeEmptyDOMElement();
  expect(region.className).not.toMatch(/hidden/);
  expect(screen.getByRole('button', { name: '개요 저장' }).parentElement).toContainElement(region);
  rerender(
    <EventForm
      section="overview"
      event={makeEvent()}
      ops={ops}
      onSave={vi.fn()}
      status="저장했습니다"
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('저장했습니다');
});

test('가져온 제안을 폼에 병합해도 저장하지 않은 다른 입력과 공개 확정은 그대로다', async () => {
  const onSave = vi.fn();
  const event = makeEvent({ name: { value: '옛 이름', confirmed: true } });
  const { rerender } = render(
    <EventForm section="overview" event={event} ops={ops} onSave={onSave} />,
  );
  await userEvent.type(screen.getByLabelText('장소'), '직접 쓴 장소');
  rerender(
    <EventForm
      section="overview"
      event={event}
      ops={ops}
      onSave={onSave}
      applyValues={{ seq: 1, values: { name: '새 이름' } }}
    />,
  );
  await waitFor(() => expect(screen.getByLabelText('행사명')).toHaveValue('새 이름'));
  expect(screen.getByLabelText('장소')).toHaveValue('직접 쓴 장소');
  expect(screen.getByRole('checkbox', { name: '행사명 공개 확정' })).toBeChecked();
  expect(onSave).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: '개요 저장' }));
  await waitFor(() => expect(onSave).toHaveBeenCalled());
  expect(onSave.mock.calls[0][0].public.name).toEqual({ value: '새 이름', confirmed: true });
});

test('제안을 채운 뒤 onApplied(seq)로 알려 부모가 한 번만 쓰게 한다', async () => {
  const onApplied = vi.fn();
  const event = makeEvent();
  render(
    <EventForm
      section="overview"
      event={event}
      ops={ops}
      onSave={vi.fn()}
      applyValues={{ seq: 3, values: { venue: '예시홀' } }}
      onApplied={onApplied}
    />,
  );
  await waitFor(() => expect(screen.getByLabelText('장소')).toHaveValue('예시홀'));
  expect(onApplied).toHaveBeenCalledTimes(1);
  expect(onApplied).toHaveBeenCalledWith(3);
});
