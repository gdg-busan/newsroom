'use client';

import { useMutation } from '@tanstack/react-query';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';
import type { NewPostRequest } from '../ui/new-post-form';

/** 「새 글」 요청. 행사 글과 일반 글 모두 `/api/posts/generate`가 받는다. */
export function useCreatePost() {
  return useMutation({
    mutationFn: async (input: NewPostRequest): Promise<{ postId: string }> => {
      const token = await getIdTokenOrThrow();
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
