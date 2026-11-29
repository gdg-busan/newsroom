import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { getIdToken: async () => 'id' } }),
}));

import { GoogleConnectionPanel } from './google-connection-panel';

const fetchMock = vi.fn();

function renderWith(res: () => Response) {
  fetchMock.mockImplementation(async () => res());
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <GoogleConnectionPanel />
    </QueryClientProvider>,
  );
}

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  fetchMock.mockReset();
});

test('연결돼 있으면 계정과 설명을 보이고 버튼이 없다', async () => {
  renderWith(() =>
    Response.json({
      connected: true,
      accountEmail: 'contact.gdgbusan@gmail.com',
      needsReauth: false,
      canReadSheets: true,
    }),
  );
  expect(await screen.findByText('contact.gdgbusan@gmail.com 연결됨')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Google 연결' })).toBeInTheDocument();
  expect(
    screen.getByText('연결은 개발 담당이 서버에서 합니다. 운영진은 할 일이 없습니다.'),
  ).toBeInTheDocument();
  expect(screen.queryByRole('button')).toBeNull();
});

test('다시 연결이 필요하면 알린다', async () => {
  renderWith(() =>
    Response.json({
      connected: true,
      accountEmail: 'contact.gdgbusan@gmail.com',
      needsReauth: true,
      canReadSheets: false,
    }),
  );
  expect(await screen.findByText('다시 연결이 필요합니다')).toBeInTheDocument();
});

test('연결됐지만 시트 읽기 권한이 없으면 안내한다', async () => {
  renderWith(() =>
    Response.json({
      connected: true,
      accountEmail: 'contact.gdgbusan@gmail.com',
      needsReauth: false,
      canReadSheets: false,
    }),
  );
  expect(
    await screen.findByText('시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.'),
  ).toBeInTheDocument();
});

test('연결이 없으면 연결되지 않음', async () => {
  renderWith(() =>
    Response.json({
      connected: false,
      accountEmail: null,
      needsReauth: false,
      canReadSheets: false,
    }),
  );
  expect(await screen.findByText('연결되지 않음')).toBeInTheDocument();
});

test('응답이 실패하면 불러오지 못했다고 알린다', async () => {
  renderWith(() => Response.json({ error: 'x' }, { status: 500 }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'Google Calendar 연결 상태를 불러오지 못했습니다.',
  );
});
