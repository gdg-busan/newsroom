'use client';

import { useQuery } from '@tanstack/react-query';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';
import type { GoogleConnectionStatus } from './model';

/** 연결 여부·계정·다시 연결 필요 여부. 토큰은 서버가 돌려주지 않는다. */
export function useGoogleConnection() {
  return useQuery({
    queryKey: ['google', 'connection'],
    queryFn: async (): Promise<GoogleConnectionStatus> => {
      const token = await getIdTokenOrThrow();
      const res = await fetch('/api/google/connection', {
        headers: { authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? 'Google 연결 상태를 불러오지 못했습니다');
      return body;
    },
    staleTime: 60_000,
  });
}
