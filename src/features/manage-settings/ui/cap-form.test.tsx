import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { CapForm } from './cap-form';

afterEach(cleanup);

const byKind = { extract: 1.5, eventPost: 2, news: 0, revise: 0.25 };

test('이번 달 금액과 작업 종류별 합계를 표로 보인다', () => {
  render(<CapForm capUsd={100} spentUsd={3.75} byKind={byKind} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 2, name: 'Claude 사용량' })).toBeInTheDocument();
  const row = screen.getByRole('row', { name: /행사 글/ });
  expect(within(row).getByText('$2.00')).toBeInTheDocument();
  expect(screen.getByText('$3.75')).toBeInTheDocument();
});

test('0 이하 한도는 저장하지 않고 알리며, 올바른 값은 숫자로 넘긴다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<CapForm capUsd={100} spentUsd={0} byKind={byKind} onSave={onSave} />);
  const input = screen.getByLabelText('월 한도(USD)');
  await user.clear(input);
  await user.type(input, '0');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('0보다 큰');
  await user.clear(input);
  await user.type(input, '50');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith(50);
});
