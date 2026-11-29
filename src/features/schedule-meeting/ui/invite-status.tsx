'use client';

import { useState } from 'react';
import type { Meeting } from '@/entities/meeting';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { sendInviteRequest } from '../api/meeting-client';

const REASONS = {
  notConnected: 'Google Calendar가 연결되지 않았습니다.',
  reauth: 'Google Calendar 연결이 끊겼습니다. 개발 담당에게 다시 연결을 요청해 주세요.',
  error: 'Google Calendar 요청이 실패했습니다.',
} as const;

/** 회의 화면 제목 아래의 Calendar 초대 상태. 결과는 회의 구독이 다시 그린다. */
export function InviteStatus({ meeting }: { meeting: Meeting }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const { calendar } = meeting;

  if (calendar?.status === 'created')
    return (
      <p className="mt-2 flex flex-wrap gap-4 text-sm">
        {calendar.meetUrl && (
          <a href={calendar.meetUrl} target="_blank" rel="noreferrer">
            Meet 참여
          </a>
        )}
        <a href={calendar.htmlLink} target="_blank" rel="noreferrer">
          캘린더에서 보기
        </a>
      </p>
    );

  async function send() {
    setError('');
    setPending(true);
    try {
      await sendInviteRequest(meeting.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '초대를 보내지 못했습니다');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-2 grid gap-2">
      {calendar?.status === 'failed' && (
        <ErrorText className="flex-wrap">
          <span>캘린더 초대를 보내지 못했습니다.</span>
          <span>{REASONS[calendar.reason]}</span>
        </ErrorText>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        disabled={pending}
        onClick={send}
      >
        {calendar ? '다시 보내기' : '캘린더 초대 보내기'}
      </Button>
    </div>
  );
}
