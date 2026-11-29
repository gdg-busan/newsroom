import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { StyleSamplesForm } from './style-samples-form';

afterEach(cleanup);
const samples = [{ id: 's1', channel: 'threads' as const, text: '첫 샘플' }];

test('삭제는 두 단계다: 「정말 삭제」에 포커스가 가고 Escape로 취소한다', async () => {
  const user = userEvent.setup();
  const onDelete = vi.fn().mockResolvedValue(undefined);
  render(
    <StyleSamplesForm samples={samples} maxChars={4000} onAdd={vi.fn()} onDelete={onDelete} />,
  );
  await user.click(screen.getByRole('button', { name: /샘플 삭제/ }));
  expect(onDelete).not.toHaveBeenCalled();
  const confirm = screen.getByRole('button', { name: '정말 삭제' });
  expect(confirm).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('button', { name: '정말 삭제' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /샘플 삭제/ }));
  await user.click(screen.getByRole('button', { name: '정말 삭제' }));
  expect(onDelete).toHaveBeenCalledWith('s1');
});

test('삭제 실패는 해당 항목 옆에 보인다', async () => {
  const user = userEvent.setup();
  render(
    <StyleSamplesForm
      samples={samples}
      maxChars={4000}
      onAdd={vi.fn()}
      onDelete={vi.fn().mockRejectedValue(new Error('x'))}
    />,
  );
  await user.click(screen.getByRole('button', { name: /샘플 삭제/ }));
  await user.click(screen.getByRole('button', { name: '정말 삭제' }));
  expect(await screen.findByText(/삭제하지 못했습니다/)).toBeInTheDocument();
});

test('본문은 4000자까지이고 글자 수를 보인다', async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  render(<StyleSamplesForm samples={[]} maxChars={4000} onAdd={onAdd} onDelete={vi.fn()} />);
  const box = screen.getByLabelText('샘플 본문');
  await user.click(box);
  await user.paste('가'.repeat(4001));
  expect(screen.getByText('4001 / 4000자')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '샘플 추가' }));
  expect(onAdd).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('4000자');
});

test('샘플 길이 한도는 설정 값을 따른다', async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn().mockResolvedValue(undefined);
  render(<StyleSamplesForm samples={[]} maxChars={1000} onAdd={onAdd} onDelete={vi.fn()} />);
  expect(screen.getByText('0 / 1000자')).toBeInTheDocument();
  await user.click(screen.getByLabelText('샘플 본문'));
  await user.paste('가'.repeat(1001));
  await user.click(screen.getByRole('button', { name: '샘플 추가' }));
  expect(onAdd).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('1000자까지');
});

test('목록은 두 줄까지 줄여 보이고 「전체 보기」로 펼치고 「접기」로 다시 줄인다', async () => {
  const user = userEvent.setup();
  const text = '첫 줄\n둘째 줄\n셋째 줄';
  render(
    <StyleSamplesForm
      samples={[{ id: 's1', channel: 'instagram', text }]}
      maxChars={4000}
      onAdd={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  const body = screen.getByText(/첫 줄/);
  expect(body).toHaveClass('line-clamp-2');
  const more = screen.getByRole('button', { name: '전체 보기' });
  expect(more).toHaveAttribute('aria-expanded', 'false');
  expect(more).toHaveAttribute('aria-controls', body.id);
  await user.click(more);
  expect(body).not.toHaveClass('line-clamp-2');
  await user.click(screen.getByRole('button', { name: '접기' }));
  expect(body).toHaveClass('line-clamp-2');
});
