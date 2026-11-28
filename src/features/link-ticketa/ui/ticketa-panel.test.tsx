import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';

vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { getIdToken: async () => 'tok' } }),
}));

import { TicketaPanel } from './ticketa-panel';

// jsdom에는 Radix Select가 쓰는 포인터·스크롤 API가 없다.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function stubApi(routes: { events?: unknown; prefill?: unknown }) {
  const fn = vi.fn(async (url: string) =>
    Response.json(url.includes('prefill') ? routes.prefill : (routes.events ?? { events: [] })),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

function setup(
  event = makeEvent(),
  handlers: { onApplyProposals?: () => void; onLink?: () => void } = {},
) {
  const onApplyProposals = handlers.onApplyProposals ?? vi.fn();
  const onLink = handlers.onLink ?? vi.fn();
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <TicketaPanel event={event} onApplyProposals={onApplyProposals} onLink={onLink} />
    </QueryClientProvider>,
  );
  return { onApplyProposals, onLink };
}

test('링크를 label로 찾고 제안 중 체크한 것만 넘긴다', async () => {
  stubApi({
    prefill: {
      proposals: { name: '예시 행사', venue: '예시홀', signupUrl: 'https://ticketa.co/event/x' },
    },
  });
  const { onApplyProposals } = setup();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('티켓타코 행사 링크'), 'https://ticketa.co/event/x');
  await user.click(screen.getByRole('button', { name: '정보 가져오기' }));
  const group = await screen.findByRole('group', { name: '가져온 정보' });
  expect(group).toBeTruthy();
  await user.click(screen.getByRole('checkbox', { name: /장소/ }));
  await user.click(screen.getByRole('button', { name: '선택한 정보 반영' }));
  expect(onApplyProposals).toHaveBeenCalledWith({
    name: '예시 행사',
    signupUrl: 'https://ticketa.co/event/x',
  });
});

test('가져오지 못하면 오류를 알린다', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      url.includes('prefill')
        ? Response.json({ error: 'x' }, { status: 502 })
        : Response.json({ events: [] }),
    ),
  );
  setup();
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('티켓타코 행사 링크'), 'https://ticketa.co/event/x');
  await user.click(screen.getByRole('button', { name: '정보 가져오기' }));
  expect((await screen.findByRole('alert')).textContent).toContain('가져오지 못했습니다');
});

test('API 키가 없으면 연결 영역 대신 안내를 보여 준다', async () => {
  stubApi({ events: { events: [], disabled: true } });
  setup();
  expect(
    await screen.findByText('티켓타코 API 키를 설정하면 신청 인원을 볼 수 있습니다'),
  ).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
});

test('행사를 골라 연결한다', async () => {
  stubApi({
    events: { events: [{ id: 't1', title: '예시 행사', startAt: '2026-08-22T14:00:00+09:00' }] },
  });
  const { onLink } = setup();
  const user = userEvent.setup();
  await user.click(await screen.findByRole('combobox', { name: '티켓타코 행사 선택' }));
  await user.click(await screen.findByRole('option', { name: /예시 행사/ }));
  expect(onLink).toHaveBeenCalledWith('t1');
});

test('신청 인원은 글자로 보여 주고 동기화 시각을 time으로 표시한다', async () => {
  stubApi({ events: { events: [] } });
  setup(
    makeEvent(
      { capacity: { value: '80명', confirmed: true } },
      { ticketa: { eventId: 't1', registeredCount: 70, syncedAt: '2026-11-28T08:00:00+09:00' } },
    ),
  );
  expect(await screen.findByText('신청 70명 / 정원 80명')).toBeTruthy();
  await waitFor(() =>
    expect(document.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-11-28T08:00:00+09:00',
    ),
  );
});
