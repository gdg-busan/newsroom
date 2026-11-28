import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { getIdToken: async () => 'id' } }),
}));

import { MetaConnectionStatus } from './meta-connection-form';

const fetchMock = vi.fn();
const NOW = new Date('2026-11-28T00:00:00Z');

function renderStatus(status: unknown) {
  fetchMock.mockImplementation(async () => Response.json(status));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MetaConnectionStatus now={NOW} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

const acct = (o: object = {}) => ({
  username: 'gdg_busan',
  expiresAt: null,
  refreshedAt: '2026-11-27T03:00:00.000Z',
  refreshFailedAt: null,
  ...o,
});

test('입력칸과 연결 버튼이 없다', async () => {
  renderStatus({ instagram: acct(), threads: null });
  await screen.findByRole('region', { name: '인스타그램' });
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByLabelText(/토큰|계정 ID/)).toBeNull();
  expect(screen.queryByRole('button')).toBeNull();
});

test('연결이 없으면 개발 담당에게 알리라고 안내한다', async () => {
  renderStatus({ instagram: null, threads: null });
  expect(
    await screen.findAllByText('아직 연결되지 않았습니다. 개발 담당에게 알려 주세요'),
  ).toHaveLength(2);
});

test('Instagram은 연결됨·만료 없음·마지막 갱신을 보인다', async () => {
  renderStatus({ instagram: acct(), threads: null });
  const ig = await screen.findByRole('region', { name: '인스타그램' });
  expect(within(ig).getByText('@gdg_busan 연결됨')).toBeInTheDocument();
  expect(within(ig).getByText('만료 없음')).toBeInTheDocument();
  expect(within(ig).getByText('2026.11.27 12:00')).toHaveAttribute(
    'datetime',
    '2026-11-27T03:00:00.000Z',
  );
});

test('만료가 가깝거나 갱신에 실패하면 알림 영역에 경고와 실패 시각을 보인다', async () => {
  renderStatus({
    instagram: null,
    threads: acct({
      expiresAt: '2026-12-05T00:00:00.000Z',
      refreshFailedAt: '2026-11-27T00:00:00.000Z',
    }),
  });
  const th = await screen.findByRole('region', { name: '스레드' });
  expect(within(th).getByText('2026.12.05 09:00')).toHaveAttribute(
    'datetime',
    '2026-12-05T00:00:00.000Z',
  );
  expect(within(th).getByText('2026.11.27 09:00')).toBeInTheDocument();
  expect(
    within(th)
      .getByText(/토큰 갱신에 실패했습니다/)
      .closest('[role=alert]'),
  ).not.toBeNull();
});
