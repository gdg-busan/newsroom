import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { getIdToken: async () => 'id' } }),
}));

import { MetaConnectionForm } from './meta-connection-form';

const fetchMock = vi.fn();
const NOW = new Date('2026-11-28T00:00:00Z');

function renderForm(status: unknown) {
  fetchMock.mockImplementation(async (_url: string, init?: RequestInit) =>
    !init?.method
      ? Response.json(status)
      : Response.json({ username: 'gdgbusan', expiresAt: '2027-01-27T00:00:00.000Z' }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MetaConnectionForm now={NOW} />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

test('토큰 입력은 가려지고 자동 완성을 끄며, 연결하면 플랫폼과 토큰을 보낸다', async () => {
  const user = userEvent.setup();
  renderForm({ instagram: null, threads: null });
  const input = await screen.findByLabelText('인스타그램 토큰');
  expect(input).toHaveAttribute('type', 'password');
  expect(input).toHaveAttribute('autocomplete', 'off');
  await user.type(input, 'EAAfake');
  await user.type(screen.getByLabelText('Instagram 계정 ID'), '17840000000000000');
  const section = screen.getByRole('region', { name: '인스타그램' });
  await user.click(within(section).getByRole('button', { name: '연결' }));
  const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
  expect(JSON.parse(post?.[1].body)).toEqual({
    platform: 'instagram',
    token: 'EAAfake',
    accountId: '17840000000000000',
  });
  expect(await screen.findByText('인스타그램 계정을 연결했습니다')).toBeInTheDocument();
  expect(input).toHaveValue('');
});

test('연결된 계정은 이름과 만료 일시를 보이고, 만료가 가까우면 경고한다', async () => {
  renderForm({
    instagram: {
      username: 'gdgbusan',
      expiresAt: '2026-12-05T00:00:00.000Z',
      refreshFailedAt: null,
    },
    threads: {
      username: 'gdgbusan_th',
      expiresAt: '2027-01-27T00:00:00.000Z',
      refreshFailedAt: '2026-11-27T00:00:00.000Z',
    },
  });
  const ig = await screen.findByRole('region', { name: '인스타그램' });
  expect(await within(ig).findByText('@gdgbusan')).toBeInTheDocument();
  expect(within(ig).getByText('2026.12.05 09:00')).toHaveAttribute(
    'datetime',
    '2026-12-05T00:00:00.000Z',
  );
  expect(
    within(ig)
      .getByText(/14일 안에 연결이 만료됩니다/)
      .closest('[role=alert]'),
  ).not.toBeNull();
  const th = screen.getByRole('region', { name: '스레드' });
  expect(
    within(th)
      .getByText(/토큰 갱신에 실패했습니다/)
      .closest('[role=alert]'),
  ).not.toBeNull();
  expect(within(th).getByRole('button', { name: '연결 해제' })).toBeInTheDocument();
});

test('인스타그램은 만료 없음으로 보이고 경고가 없다. 계정 ID는 숫자일 때만 연결할 수 있다', async () => {
  const user = userEvent.setup();
  renderForm({
    instagram: { username: 'gdgbusan', expiresAt: null, refreshFailedAt: null },
    threads: null,
  });
  const ig = await screen.findByRole('region', { name: '인스타그램' });
  expect(await within(ig).findByText('@gdgbusan')).toBeInTheDocument();
  expect(within(ig).getByText(/만료 없음/)).toBeInTheDocument();
  expect(within(ig).queryByText(/만료됩니다|만료됐습니다/)).toBeNull();
  const id = within(ig).getByLabelText('Instagram 계정 ID');
  expect(id).toHaveAccessibleDescription('Meta 앱 대시보드의 Instagram 계정 아래 숫자');
  await user.type(within(ig).getByLabelText('인스타그램 토큰'), 'EAAfake');
  await user.type(id, 'abc');
  expect(within(ig).getByRole('button', { name: '연결' })).toBeDisabled();
  expect(id).toBeRequired();
  expect(id).toBeInvalid();
  expect(id).toHaveAccessibleDescription(/숫자만 입력해 주세요/);
  expect(screen.getByRole('region', { name: '스레드' })).not.toHaveTextContent('Instagram 계정 ID');
});
