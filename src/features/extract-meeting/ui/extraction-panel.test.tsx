import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { ExtractionPanel } from './extraction-panel';

const repo = vi.hoisted(() => ({
  createTasks: vi.fn().mockResolvedValue(undefined),
  addTextBlocks: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('@/entities/task', async (orig) => ({
  ...(await orig<typeof import('@/entities/task')>()),
  createTasks: repo.createTasks,
}));
vi.mock('@/entities/meeting', async (orig) => ({
  ...(await orig<typeof import('@/entities/meeting')>()),
  addTextBlocks: repo.addTextBlocks,
}));

const extraction = {
  decisions: ['장소는 센텀으로 한다'],
  tasks: [
    { title: '포스터 제작', assigneeEmail: 'a@gdg.dev', due: '2026-12-04' },
    { title: '간식 주문', assigneeEmail: null, due: null },
  ],
  undecided: ['연사 섭외'],
  eventFieldProposals: [{ key: 'venue', value: '센텀', evidence: '장소는 센텀' }],
};

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.stubGlobal('ResizeObserver', ResizeObserverStub);
  vi.clearAllMocks();
});

function mount(
  onApplyProposals = vi.fn().mockResolvedValue(undefined),
  confirmedKeys: string[] = [],
) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => extraction }));
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ExtractionPanel
        meetingId="m1"
        eventId="e1"
        email="b@gdg.dev"
        getIdToken={async () => 'tok'}
        onApplyProposals={onApplyProposals}
        confirmedKeys={confirmedKeys as never}
      />
    </QueryClientProvider>,
  );
  return onApplyProposals;
}

test('결과를 네 묶음으로 보여주고 Bearer 토큰으로 요청한다', async () => {
  mount();
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  for (const name of ['할 일', '결정 사항', '미정 항목', '행사 정보 제안']) {
    expect(await screen.findByRole('group', { name })).toBeInTheDocument();
  }
  expect(fetch).toHaveBeenCalledWith(
    '/api/meetings/m1/extract',
    expect.objectContaining({ headers: { authorization: 'Bearer tok' } }),
  );
});

test('선택한 항목만 저장한다', async () => {
  const apply = mount();
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  await userEvent.click(await screen.findByRole('checkbox', { name: /포스터 제작/ }));
  await userEvent.click(screen.getByRole('checkbox', { name: /연사 섭외/ }));
  await userEvent.click(screen.getByRole('checkbox', { name: /^장소: 센텀/ }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 항목 저장' }));
  await waitFor(() => expect(repo.createTasks).toHaveBeenCalledTimes(1));
  expect(repo.createTasks).toHaveBeenCalledWith([
    {
      title: '포스터 제작',
      assigneeEmail: 'a@gdg.dev',
      due: '2026-12-04',
      status: 'open',
      eventId: 'e1',
      meetingId: 'm1',
      carriedFrom: [],
    },
  ]);
  expect(repo.addTextBlocks).toHaveBeenCalledWith('m1', 'memo', ['미정: 연사 섭외'], 'b@gdg.dev');
  expect(apply).toHaveBeenCalledWith([extraction.eventFieldProposals[0]]);
});

test('일부 쓰기가 실패하면 실패한 묶음을 알리고, 재시도에서 앞 묶음을 다시 쓰지 않는다', async () => {
  mount();
  repo.addTextBlocks.mockRejectedValueOnce(new Error('x'));
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  await userEvent.click(await screen.findByRole('checkbox', { name: /포스터 제작/ }));
  await userEvent.click(screen.getByRole('checkbox', { name: /연사 섭외/ }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 항목 저장' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('결정 사항·미정 항목');
  await userEvent.click(screen.getByRole('button', { name: '선택한 항목 저장' }));
  await waitFor(() => expect(repo.addTextBlocks).toHaveBeenCalledTimes(2));
  expect(repo.createTasks).toHaveBeenCalledTimes(1);
});

test('행사 정보를 바꿔 재확인이 필요해진 글 수를 알린다', async () => {
  mount(vi.fn().mockResolvedValue({ recheckCount: 2 }));
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  await userEvent.click(await screen.findByRole('checkbox', { name: /^장소: 센텀/ }));
  await userEvent.click(screen.getByRole('button', { name: '선택한 항목 저장' }));
  expect(await screen.findByText(/게시글 2건이 재확인 필요로 바뀌었습니다/)).toBeInTheDocument();
});

test('공개 확정된 필드를 바꾸는 제안에는 안내를 붙인다', async () => {
  mount(undefined, ['venue']);
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  expect(await screen.findByText(/공개 확정된 값을 바꿉니다/)).toBeInTheDocument();
});

test('재정리가 실패하면 이전 결과를 숨긴다', async () => {
  mount();
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  await screen.findByRole('group', { name: '할 일' });
  vi.mocked(fetch).mockResolvedValueOnce({
    ok: false,
    json: async () => ({ error: '실패' }),
  } as Response);
  await userEvent.click(screen.getByRole('button', { name: '회의 정리' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('실패');
  expect(screen.queryByRole('group', { name: '할 일' })).not.toBeInTheDocument();
});
