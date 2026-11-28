'use client';

import { useMutation } from '@tanstack/react-query';
import type { Extraction } from './extract-meeting.server';

export type { Extraction };

/** 클라이언트에서는 타입만 가져온다. 서버 모듈 본문은 번들에 들어가지 않는다. */
export function useExtractMeeting(meetingId: string, getIdToken: () => Promise<string>) {
  return useMutation({
    mutationFn: async (): Promise<Extraction> => {
      const res = await fetch(`/api/meetings/${meetingId}/extract`, {
        method: 'POST',
        headers: { authorization: `Bearer ${await getIdToken()}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? '회의를 정리하지 못했습니다');
      return body;
    },
  });
}
