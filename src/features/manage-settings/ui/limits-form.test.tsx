import { cleanup, render as rtlRender, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { LimitsForm } from './limits-form';
import { PhrasesForm } from './phrases-form';

afterEach(cleanup);

/** 폼은 저장 버튼 없이 저장 바에 등록한다. */
const render = (ui: React.ReactElement) =>
  rtlRender(
    <SaveGroup>
      {ui}
      <SaveBar />
    </SaveGroup>,
  );

test('저장된 값은 채우고 없는 항목은 비워 둔 채 기본값을 안내한다', () => {
  render(<LimitsForm stored={{ styleSampleMaxChars: 1000 }} onSave={vi.fn()} />);
  expect(screen.getByRole('heading', { level: 3, name: '입력 제한' })).toBeInTheDocument();
  expect(screen.getByLabelText('문체 샘플 최대 글자 수')).toHaveValue(1000);
  expect(screen.getByLabelText('운영진 메모 최대 글자 수')).toHaveValue(null);
  expect(screen.getAllByText(/기본 2000 · 200~10000/).length).toBeGreaterThan(0);
});

test('범위 밖 값은 저장하지 않고 항목 옆에 이유를 보인다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn();
  render(<LimitsForm stored={{}} onSave={onSave} />);
  await user.type(screen.getByLabelText('운영진 메모 최대 글자 수'), '100');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).not.toHaveBeenCalled();
  const input = screen.getByLabelText('운영진 메모 최대 글자 수');
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText(/200 이상 10000 이하/)).toBeInTheDocument();
});

test('빈 칸은 기본값 사용으로 저장한다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(<LimitsForm stored={{ memoMaxChars: 3000 }} onSave={onSave} />);
  await user.clear(screen.getByLabelText('운영진 메모 최대 글자 수'));
  await user.type(screen.getByLabelText('문체 샘플 최대 글자 수'), '1000');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(onSave).toHaveBeenCalledWith({ styleSampleMaxChars: 1000 });
  expect(await screen.findByText('저장했습니다')).toBeInTheDocument();
});

test('저장에 실패하면 저장 바가 알리고 입력은 그대로 남는다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockRejectedValue(new Error('x'));
  render(<LimitsForm stored={{}} onSave={onSave} />);
  await user.type(screen.getByLabelText('운영진 메모 최대 글자 수'), '3000');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('저장하지 못했습니다. 다시 시도해 주세요.')).toBeInTheDocument();
  expect(screen.getByLabelText('운영진 메모 최대 글자 수')).toHaveValue(3000);
});

test('다른 폼과 함께 저장할 때 한 칸이라도 틀리면 어느 폼도 저장하지 않고 틀린 칸으로 포커스한다', async () => {
  const user = userEvent.setup();
  const saveList = vi.fn().mockResolvedValue(undefined);
  const saveLimits = vi.fn().mockResolvedValue(undefined);
  render(
    <>
      <PhrasesForm maxItems={30} values={[]} onSave={saveList} />
      <LimitsForm stored={{}} onSave={saveLimits} />
    </>,
  );
  await user.type(screen.getByLabelText('금지 표현 목록'), '혁신적인');
  await user.type(screen.getByLabelText('문체 샘플 최대 글자 수'), '1');
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByText('입력한 값을 확인해 주세요.')).toHaveAttribute('role', 'alert');
  expect(saveList).not.toHaveBeenCalled();
  expect(saveLimits).not.toHaveBeenCalled();
  expect(screen.getByLabelText('문체 샘플 최대 글자 수')).toHaveFocus();
});
