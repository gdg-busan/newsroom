import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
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

test('행사 상세의 h1 바로 아래 구역이라 제목은 h2다', () => {
  stubApi({});
  setup();
  expect(screen.getByRole('heading', { level: 2, name: '티켓타코' })).toBeInTheDocument();
});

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
  expect(onLink).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '연결' }));
  expect(onLink).toHaveBeenCalledWith('t1');
});

const linkedEvent = () =>
  makeEvent({}, { ticketa: { eventId: 't1', registeredCount: 5, syncedAt: null } });

test('연결 해제는 같은 자리에서 한 번 더 확인하고 Escape로 취소한다', async () => {
  stubApi({ events: { events: [{ id: 't1', title: '예시 행사', startAt: '' }] } });
  const { onLink } = setup(linkedEvent());
  const user = userEvent.setup();
  expect(await screen.findByText(/예시 행사/)).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
  await user.click(screen.getByRole('button', { name: '연결 해제' }));
  expect(onLink).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  expect(screen.getByRole('button', { name: '연결 해제' })).toHaveFocus();
  await user.click(screen.getByRole('button', { name: '연결 해제' }));
  await user.click(screen.getByRole('button', { name: '정말 해제' }));
  expect(onLink).toHaveBeenCalledWith(null);
});

const Harness = () => {
  const [event, setEvent] = useState(linkedEvent());
  return (
    <QueryClientProvider client={new QueryClient()}>
      <TicketaPanel
        event={event}
        onApplyProposals={vi.fn()}
        onLink={(id) =>
          setEvent(
            makeEvent({}, { ticketa: { eventId: id, registeredCount: null, syncedAt: null } }),
          )
        }
      />
    </QueryClientProvider>
  );
};

test('해제하면 선택 상자가 비고 상태로 알린다', async () => {
  stubApi({ events: { events: [{ id: 't1', title: '예시 행사', startAt: '' }] } });
  render(<Harness />);
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: '연결 해제' }));
  await user.click(screen.getByRole('button', { name: '정말 해제' }));
  const select = await screen.findByRole('combobox', { name: '티켓타코 행사 선택' });
  expect(select).toHaveTextContent('행사를 고르세요');
  expect(screen.getByRole('status')).toHaveTextContent('연결을 해제했습니다');
  await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
});

test('신청 인원은 글자로 보여 주고 동기화 시각을 time으로 표시한다', async () => {
  stubApi({ events: { events: [] } });
  setup(
    makeEvent(
      { capacity: { value: '80명', confirmed: true } },
      { ticketa: { eventId: 't1', registeredCount: 70, syncedAt: '2026-11-28T08:00:00+09:00' } },
    ),
  );
  expect(await screen.findByText(/신청 70명 \/ 정원 80명/)).toBeTruthy();
  await waitFor(() =>
    expect(document.querySelector('time')?.getAttribute('datetime')).toBe(
      '2026-11-28T08:00:00+09:00',
    ),
  );
});
