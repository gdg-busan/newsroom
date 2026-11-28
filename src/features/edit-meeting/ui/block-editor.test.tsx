import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { LOCK_MS, makeBlock } from '@/entities/meeting';
import { BlockEditor } from './block-editor';

const repo = vi.hoisted(() => ({
  claimBlock: vi.fn().mockResolvedValue(true),
  saveBlockText: vi.fn().mockResolvedValue(undefined),
  releaseBlock: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  ...repo,
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

test('잠긴 블록은 읽기 전용이고 편집자를 알린다', () => {
  render(
    <BlockEditor
      meetingId="m1"
      email="b@gdg.dev"
      block={makeBlock({
        section: 'memo',
        editingBy: 'a@gdg.dev',
        editingUntil: Date.now() + LOCK_MS,
      })}
    />,
  );
  expect(screen.getByRole('textbox', { name: '메모 항목' })).toHaveAttribute('readonly');
  expect(screen.getByRole('status')).toHaveTextContent('a@gdg.dev님 편집 중');
});

test('포커스하면 잠그고, 입력은 디바운스해 저장하며, 포커스가 나가면 푼다', async () => {
  render(<BlockEditor meetingId="m1" email="b@gdg.dev" block={makeBlock({ id: 'b1' })} />);
  const box = screen.getByRole('textbox', { name: '메모 항목' });
  await userEvent.click(box);
  expect(repo.claimBlock).toHaveBeenCalledWith('m1', 'b1', 'b@gdg.dev');
  await userEvent.type(box, 'abc');
  expect(repo.saveBlockText).not.toHaveBeenCalled();
  await waitFor(() => expect(repo.saveBlockText).toHaveBeenCalledTimes(1), { timeout: 1500 });
  expect(repo.saveBlockText).toHaveBeenCalledWith('m1', 'b1', 'abc', 'b@gdg.dev');
  await userEvent.tab();
  expect(repo.releaseBlock).toHaveBeenCalledWith('m1', 'b1', 'b@gdg.dev');
});
