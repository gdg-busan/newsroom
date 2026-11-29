'use client';

import { useMutation } from '@tanstack/react-query';
import type { EventStage } from '@/entities/post';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';

type Input = {
  eventId: string;
  stage: EventStage;
  /** 카운트다운의 D-값. */
  day?: number;
  postId?: string;
  operatorMemo?: string;
  /** 글이 있으면 다시 만들지 않는다(409). */
  onlyIfMissing?: boolean;
  /** 새 글의 예약 시각(ISO). */
  scheduledAt?: string;
};

async function requestGenerate(body: object): Promise<{ postId: string }> {
  const token = await getIdTokenOrThrow();
  const res = await fetch('/api/posts/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? '초안 작업을 시작하지 못했습니다');
  return json;
}

/** 클라이언트에서는 API만 부른다. 서버 모듈 본문은 번들에 들어가지 않는다. */
export function useRequestGeneration() {
  return useMutation({ mutationFn: (input: Input) => requestGenerate(input) });
}

/** 일반 글(행사 없는 글)을 같은 문서로 처음부터 다시 만든다. */
export function useRegeneratePost() {
  return useMutation({ mutationFn: (postId: string) => requestGenerate({ postId }) });
}
