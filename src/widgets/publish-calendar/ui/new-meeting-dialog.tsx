'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { MeetingForm } from '@/features/schedule-meeting';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/shared/ui/dialog';

type Notice = { id: string; inviteFailed: boolean };

/** 달력을 떠나지 않고 회의를 만든다. 만든 뒤 알림은 이 자리(달력 위)에 남는다. */
export function NewMeetingDialog({
  date,
  open,
  onOpenChange,
}: {
  date: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [notice, setNotice] = useState<Notice | null>(null);
  // 다음 만들기를 열면 지난 알림을 지운다.
  useEffect(() => {
    if (open) setNotice(null);
  }, [open]);

  return (
    <>
      {notice && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-[4px] border border-border bg-sheet px-4 py-3 text-sm"
        >
          <span>
            회의를 만들었습니다.{notice.inviteFailed && ' 캘린더 초대는 보내지 못했습니다.'}
          </span>
          <Link href={`/meetings/${notice.id}`} className="font-semibold text-ink underline">
            회의 열기
          </Link>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ml-auto"
            onClick={() => setNotice(null)}
          >
            닫기
          </Button>
        </div>
      )}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          aria-describedby={undefined}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        >
          <DialogHeader>
            <DialogTitle>새 회의</DialogTitle>
          </DialogHeader>
          {/* 구독 중인 달력이 새 회의를 받아 그린다. 초대가 없거나(null) 보냈으면 성공 알림만 보인다. */}
          <MeetingForm
            defaultDate={date ?? undefined}
            onCreated={({ id, calendar }) => {
              setNotice({ id, inviteFailed: calendar?.status === 'failed' });
              onOpenChange(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
