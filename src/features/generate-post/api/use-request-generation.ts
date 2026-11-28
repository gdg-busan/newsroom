'use client';

import { useMutation } from '@tanstack/react-query';
import type { EventStage } from '@/entities/post';
import { getClientAuth } from '@/shared/lib/firebase';

type Input = { eventId: string; stage: EventStage; postId?: string; operatorMemo?: string };

/** 클라이언트에서는 API만 부른다. 서버 모듈 본문은 번들에 들어가지 않는다. */
export function useRequestGeneration() {
  return useMutation({
    mutationFn: async (input: Input): Promise<{ postId: string }> => {
      const token = await getClientAuth().currentUser?.getIdToken();
      const res = await fetch('/api/posts/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
        body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? '초안 작업을 시작하지 못했습니다');
      return body;
    },
  });
}
