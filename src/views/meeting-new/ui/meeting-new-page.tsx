'use client';

import { useRouter } from 'next/navigation';
import { MeetingForm } from '@/features/schedule-meeting';

/** `eventId`가 있으면 그 행사를, `date`가 있으면 그 날짜를 미리 채운다. */
export function MeetingNewPage({ eventId, date }: { eventId?: string; date?: string }) {
  const router = useRouter();
  return (
    <div className="grid max-w-2xl gap-6">
      <h1>새 회의</h1>
      {/* 초대가 실패해도 회의는 만들어졌으므로 이동한다. 실패는 회의 화면이 보인다. */}
      <MeetingForm
        defaultEventId={eventId}
        defaultDate={date}
        onCreated={({ id }) => router.push(`/meetings/${id}`)}
      />
    </div>
  );
}
