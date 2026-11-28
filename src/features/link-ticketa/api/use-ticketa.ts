'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { getClientAuth } from '@/shared/lib/firebase';
import type { EventPageProposals } from '@/shared/lib/ticketa';

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await getClientAuth().currentUser?.getIdToken();
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? '티켓타코 요청에 실패했습니다');
  return body;
}

export type TicketaEventOption = { id: string; title: string; startAt: string };

/** 붙여넣은 링크의 공개 페이지에서 공개 정보 제안을 받는다. */
export function usePrefill() {
  return useMutation({
    mutationFn: (url: string) =>
      call<{ proposals: EventPageProposals }>('/api/ticketa/prefill', {
        method: 'POST',
        body: JSON.stringify({ url }),
      }).then((r) => r.proposals),
  });
}

/** 연결할 수 있는 티켓타코 행사. API 키가 없으면 `disabled`다. */
export function useTicketaEvents() {
  return useQuery({
    queryKey: ['ticketa', 'events'],
    queryFn: () =>
      call<{ events: TicketaEventOption[]; disabled?: boolean }>('/api/ticketa/events'),
    staleTime: 60_000,
  });
}
