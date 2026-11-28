import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { LOCK_MS, makeBlock } from '@/entities/meeting';
import { BlockEditor } from './block-editor';

const repo = vi.hoisted(() => ({
  claimBlock: vi.fn().mockResolvedValue(true),
  saveBlockText: vi.fn().mockResolvedValue(true),
  releaseBlock: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  ...repo,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.resetAllMocks();
  repo.claimBlock.mockResolvedValue(true);
  repo.saveBlockText.mockResolvedValue(true);
  repo.releaseBlock.mockResolvedValue(undefined);
});

const box = () => screen.getByRole('textbox', { name: '메모 항목' });
const mount = () =>
  render(<BlockEditor meetingId="m1" email="b@gdg.dev" block={makeBlock({ id: 'b1' })} />);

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

test('잠금이 확인될 때까지 읽기 전용이다', async () => {
  let resolve: (v: boolean) => void = () => undefined;
  repo.claimBlock.mockReturnValue(new Promise((r) => (resolve = r)));
  mount();
  fireEvent.focus(box());
  await waitFor(() => expect(box()).toHaveAttribute('readonly'));
  await act(async () => resolve(true));
  expect(box()).not.toHaveAttribute('readonly');
});

test('잠금 확인 전에 포커스가 나가면 풀고 갱신 타이머를 만들지 않는다', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  let resolve: (v: boolean) => void = () => undefined;
  repo.claimBlock.mockReturnValueOnce(new Promise((r) => (resolve = r)));
  mount();
  fireEvent.focus(box());
  fireEvent.blur(box());
  await act(async () => resolve(true));
  expect(repo.releaseBlock).toHaveBeenCalledWith('m1', 'b1', 'b@gdg.dev');
  await act(async () => vi.advanceTimersByTime(30_000));
  expect(repo.claimBlock).toHaveBeenCalledTimes(1);
});

test('갱신이 거절되면 알리고 읽기 전용으로 바꾼다', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  mount();
  await act(async () => fireEvent.focus(box()));
  repo.claimBlock.mockResolvedValue(false);
  await act(async () => vi.advanceTimersByTime(10_000));
  expect(screen.getByRole('alert')).toHaveTextContent('편집 잠금을 잃어');
  expect(box()).toHaveAttribute('readonly');
});

test('저장이 거절되면 알리고 읽기 전용으로 바꾼다', async () => {
  repo.saveBlockText.mockResolvedValue(false);
  mount();
  await act(async () => fireEvent.focus(box()));
  await act(async () => fireEvent.change(box(), { target: { value: 'x' } }));
  await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument(), { timeout: 1500 });
  expect(box()).toHaveAttribute('readonly');
});

test('언마운트하면 대기 중인 입력을 저장하고 잠금을 푼다', async () => {
  const { unmount } = mount();
  await act(async () => fireEvent.focus(box()));
  await act(async () => fireEvent.change(box(), { target: { value: 'abc' } }));
  unmount();
  await waitFor(() => expect(repo.releaseBlock).toHaveBeenCalledWith('m1', 'b1', 'b@gdg.dev'));
  expect(repo.saveBlockText).toHaveBeenCalledWith('m1', 'b1', 'abc', 'b@gdg.dev');
});

test('잠기지 않아도 알림 영역은 숨기지 않고 접근성 트리에 둔다', () => {
  mount();
  const region = screen.getByRole('status');
  expect(region).toBeEmptyDOMElement();
  expect(region.className).not.toMatch(/hidden/);
});

test('잠금 안내는 오류색이 아닌 보조 글자색과 숨긴 자물쇠 아이콘으로 보인다', () => {
  render(
    <BlockEditor
      meetingId="m1"
      email="b@gdg.dev"
      block={makeBlock({ editingBy: 'a@gdg.dev', editingUntil: Date.now() + LOCK_MS })}
    />,
  );
  const notice = screen.getByText('a@gdg.dev님 편집 중');
  expect(notice).toHaveClass('text-muted');
  expect(notice).not.toHaveClass('text-error');
  expect(notice.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});
