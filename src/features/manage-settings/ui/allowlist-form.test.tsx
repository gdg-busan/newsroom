import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { AllowlistForm } from './allowlist-form';

afterEach(cleanup);

const list = ['me@example.com', 'other@example.com'];

test('본인 이메일의 삭제 버튼은 aria-disabled이고 이유가 연결된다', async () => {
  const onRemove = vi.fn();
  render(
    <AllowlistForm
      allowlist={list}
      selfEmail="me@example.com"
      onAdd={vi.fn()}
      onRemove={onRemove}
    />,
  );
  const [mine, other] = screen.getAllByRole('button', { name: /삭제/ });
  expect(mine).toHaveAttribute('aria-disabled', 'true');
  expect(document.getElementById(mine.getAttribute('aria-describedby') ?? '')).toHaveTextContent(
    '본인 계정은 삭제할 수 없습니다',
  );
  await userEvent.setup().click(mine);
  expect(onRemove).not.toHaveBeenCalled();
  await userEvent.setup().click(other);
  expect(onRemove).toHaveBeenCalledWith('other@example.com');
});

test('마지막 한 명은 이유와 함께 삭제할 수 없다', () => {
  render(
    <AllowlistForm
      allowlist={['me@example.com']}
      selfEmail="x@example.com"
      onAdd={vi.fn()}
      onRemove={vi.fn()}
    />,
  );
  const btn = screen.getByRole('button', { name: /삭제/ });
  expect(btn).toHaveAttribute('aria-disabled', 'true');
  expect(document.getElementById(btn.getAttribute('aria-describedby') ?? '')).toHaveTextContent(
    '마지막 운영진',
  );
});

test('여러 이메일을 붙여 넣어 추가하면 정규화해 넘기고, 형식이 틀리면 알린다', async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn().mockResolvedValue(undefined);
  render(
    <AllowlistForm allowlist={list} selfEmail="me@example.com" onAdd={onAdd} onRemove={vi.fn()} />,
  );
  await user.type(screen.getByLabelText('운영진 이메일 추가'), 'New@example.com, bad');
  await user.click(screen.getByRole('button', { name: '추가' }));
  expect(onAdd).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('bad');
  await user.clear(screen.getByLabelText('운영진 이메일 추가'));
  await user.type(screen.getByLabelText('운영진 이메일 추가'), 'New@example.com');
  await user.click(screen.getByRole('button', { name: '추가' }));
  expect(onAdd).toHaveBeenCalledWith(['new@example.com']);
});
