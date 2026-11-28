'use client';

import { useMutation } from '@tanstack/react-query';
import type { Post, RevisionScope } from '@/entities/post';
import { getClientAuth } from '@/shared/lib/firebase';

type Input = { scope: RevisionScope; instruction: string };

/** 클라이언트에서는 API만 부른다. 결과 글은 문서 구독으로 화면에 돌아온다. */
export function useRevisePost(postId: string) {
  return useMutation({
    mutationFn: async (input: Input): Promise<{ post: Post }> => {
      const token = await getClientAuth().currentUser?.getIdToken();
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/revise`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(input),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? '수정하지 못했습니다. 다시 시도해 주세요');
      return body;
    },
  });
}
