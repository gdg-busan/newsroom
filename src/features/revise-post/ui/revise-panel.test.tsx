import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makePost, sampleContent } from '@/entities/post';

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  undo: vi.fn(),
  state: {} as Record<string, unknown>,
}));
vi.mock('../api/use-revise-post', () => ({
  useRevisePost: () => ({ mutate: mocks.mutate, reset: vi.fn(), ...mocks.state }),
}));
vi.mock('../api/undo-revision', () => ({ undoRevision: mocks.undo }));

import { RevisePanel } from './revise-panel';

// jsdom에는 Radix Select가 쓰는 포인터·스크롤 API가 없다.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
});
beforeEach(() => {
  vi.resetAllMocks();
  mocks.state = { isPending: false, isError: false, isSuccess: false };
});
afterEach(cleanup);

test('범위 목록에 글 전체, 카드 1~N, 캡션, 스레드 본문이 있다', async () => {
  const user = userEvent.setup();
  render(<RevisePanel post={makePost()} />);
  await user.click(screen.getByRole('combobox', { name: '수정 범위' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
    '글 전체',
    '카드 1',
    '카드 2',
    '카드 3',
    '캡션',
    '스레드 본문',
  ]);
});

test('지시가 비어 있으면 요청할 수 없고 글자 수를 보여 준다', async () => {
  const user = userEvent.setup();
  render(<RevisePanel post={makePost()} />);
  const button = screen.getByRole('button', { name: 'AI로 다시 쓰기' });
  expect(button).toBeDisabled();
  await user.type(screen.getByLabelText('무엇을 바꿀까요'), '더 짧게');
  expect(screen.getByText('4 / 500')).toBeInTheDocument();
  expect(button).toBeEnabled();
});

test('고른 범위와 지시를 보낸다', async () => {
  const user = userEvent.setup();
  render(<RevisePanel post={makePost()} />);
  await user.click(screen.getByRole('combobox', { name: '수정 범위' }));
  await user.click(screen.getByRole('option', { name: '카드 2' }));
  await user.type(screen.getByLabelText('무엇을 바꿀까요'), '제목을 줄여 주세요');
  await user.click(screen.getByRole('button', { name: 'AI로 다시 쓰기' }));
  expect(mocks.mutate).toHaveBeenCalledWith(
    { scope: { kind: 'slide', index: 1 }, instruction: '제목을 줄여 주세요' },
    expect.anything(),
  );
});

test('고치는 중에는 알리고 다시 누를 수 없다', () => {
  mocks.state = { isPending: true };
  render(<RevisePanel post={makePost()} />);
  expect(screen.getByRole('status')).toHaveTextContent('고치는 중입니다');
  expect(screen.getByRole('button', { name: 'AI로 다시 쓰기' })).toBeDisabled();
});

test('실패하면 메시지를 알린다', () => {
  mocks.state = { isError: true, error: new Error('이번 달 Claude 사용 한도에 도달했습니다') };
  render(<RevisePanel post={makePost()} />);
  expect(screen.getByRole('alert')).toHaveTextContent('이번 달 Claude 사용 한도에 도달했습니다');
});

test('되돌리기는 이전 내용이 있을 때만 보이고 누르면 되돌린다', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<RevisePanel post={makePost()} />);
  expect(screen.queryByRole('button', { name: '되돌리기' })).toBeNull();
  const post = makePost({ previousContent: sampleContent() });
  mocks.undo.mockResolvedValue(undefined);
  rerender(<RevisePanel post={post} bannedPhrases={['꿀팁']} />);
  await user.click(screen.getByRole('button', { name: '되돌리기' }));
  expect(mocks.undo).toHaveBeenCalledWith(post, ['꿀팁']);
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('이전 내용으로 되돌렸습니다'),
  );
});

test('AI 수정이 진행 중이면 되돌리기를 누를 수 없다', () => {
  mocks.state = { isPending: true, isError: false, isSuccess: false };
  render(<RevisePanel post={makePost({ previousContent: sampleContent() })} />);
  expect(screen.getByRole('button', { name: '되돌리기' })).toBeDisabled();
});

test('되돌리기가 실패하면 알린다', async () => {
  const user = userEvent.setup();
  mocks.undo.mockRejectedValue(
    new Error('다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요'),
  );
  render(<RevisePanel post={makePost({ previousContent: sampleContent() })} />);
  await user.click(screen.getByRole('button', { name: '되돌리기' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('다른 사람이 글을 고쳤습니다');
});

test('최근 수정 요청을 최신순으로 보여 준다', () => {
  const log = (instruction: string, at: string) => ({
    at,
    by: 'a@gdg.dev',
    scope: { kind: 'caption' as const },
    instruction,
  });
  render(
    <RevisePanel
      post={makePost({
        revisionLog: [
          log('첫 요청', '2026-11-28T10:00:00+09:00'),
          log('두 번째 요청', '2026-11-28T11:00:00+09:00'),
        ],
      })}
    />,
  );
  const items = screen.getAllByRole('listitem');
  expect(items[0]).toHaveTextContent('두 번째 요청');
  expect(items[1]).toHaveTextContent('첫 요청');
  expect(items[0]).toHaveTextContent('캡션');
});

test('게시 완료된 글은 요청할 수 없다', () => {
  render(<RevisePanel post={makePost({ status: 'posted' })} />);
  expect(screen.getByRole('button', { name: 'AI로 다시 쓰기' })).toBeDisabled();
});

test('패널 제목도 「AI로 다시 쓰기」이다', () => {
  render(<RevisePanel post={makePost()} />);
  expect(screen.getByRole('heading', { level: 2, name: 'AI로 다시 쓰기' })).toBeInTheDocument();
});

test('「처음부터 다시 만들기」를 누르면 onRegenerate를 부르고 진행 상태를 알린다', async () => {
  const onRegenerate = vi.fn();
  const { rerender } = render(<RevisePanel post={makePost()} />);
  expect(screen.queryByRole('button', { name: '처음부터 다시 만들기' })).toBeNull();
  rerender(<RevisePanel post={makePost()} onRegenerate={onRegenerate} />);
  await userEvent.setup().click(screen.getByRole('button', { name: '처음부터 다시 만들기' }));
  expect(onRegenerate).toHaveBeenCalled();
  rerender(<RevisePanel post={makePost()} onRegenerate={onRegenerate} regenerateState="pending" />);
  expect(screen.getByRole('status')).toHaveTextContent('다시 만들고 있습니다');
  rerender(<RevisePanel post={makePost()} onRegenerate={onRegenerate} regenerateState="success" />);
  expect(screen.getByRole('status')).toHaveTextContent('다시 만들기를 시작했습니다');
  rerender(
    <RevisePanel
      post={makePost()}
      onRegenerate={onRegenerate}
      regenerateState={{ error: '이번 달 Claude 사용 한도에 도달했습니다' }}
    />,
  );
  expect(screen.getByRole('alert')).toHaveTextContent('이번 달 Claude 사용 한도에 도달했습니다');
});

test('채널로 보내기 시작한 글은 「처음부터 다시 만들기」를 막고 이유를 연결한다', async () => {
  const onRegenerate = vi.fn();
  const post = makePost({
    status: 'failed',
    publish: {
      instagram: { state: 'failed', containerId: 'c1' } as never,
      threads: null,
      lockedUntil: null,
      lockedBy: null,
    },
  });
  render(<RevisePanel post={post} onRegenerate={onRegenerate} />);
  const button = screen.getByRole('button', { name: '처음부터 다시 만들기' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).toHaveAccessibleDescription(
    '이미 인스타그램·스레드로 보내기 시작한 글은 다시 만들 수 없습니다',
  );
  expect(button).toHaveAttribute('data-variant', 'outline');
  await userEvent.setup().click(button);
  expect(onRegenerate).not.toHaveBeenCalled();
});

test('내용이 없는 실패 글도 다시 만들 수 있다', () => {
  render(
    <RevisePanel post={makePost({ status: 'failed', content: null })} onRegenerate={vi.fn()} />,
  );
  expect(screen.getByRole('button', { name: '처음부터 다시 만들기' })).toBeEnabled();
});
