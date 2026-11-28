'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getClientAuth } from '@/shared/lib/firebase';
import type { MetaConnectionStatus, MetaPlatform } from '@/shared/lib/meta';

const PATH = '/api/meta/connection';
const KEY = ['meta', 'connection'];

async function call<T>(init: RequestInit = {}): Promise<T> {
  const token = await getClientAuth().currentUser?.getIdToken();
  const res = await fetch(PATH, {
    ...init,
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'Meta 연결 요청에 실패했습니다');
  return body;
}

/** 연결 여부·계정 이름·만료 일시. 토큰은 서버가 돌려주지 않는다. */
export function useMetaConnection() {
  return useQuery({
    queryKey: KEY,
    queryFn: () => call<MetaConnectionStatus>(),
    staleTime: 60_000,
  });
}

export function useConnectMeta() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { platform: MetaPlatform; token: string; accountId?: string }) =>
      call<{ username: string; expiresAt: string | null }>({
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDisconnectMeta() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (platform: MetaPlatform) =>
      call<{ ok: true }>({ method: 'DELETE', body: JSON.stringify({ platform }) }),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
