'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import { DEFAULT_DURATION } from '@/entities/meeting';
import { getSettings } from '@/entities/settings';
import { createMeetingRequest } from '@/features/schedule-meeting';
import { seoulDateTimeToIso } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';

const LABEL = 'text-[13px] font-semibold';

/** `eventId`가 있으면 그 행사를 미리 고른다(행사 상세의 「새 회의」). */
export function MeetingNewPage({ eventId = '' }: { eventId?: string }) {
  const router = useRouter();
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    const form = new FormData(e.currentTarget);
    const [date, time] = String(form.get('heldAt')).split('T');
    try {
      const { id } = await createMeetingRequest({
        eventId: String(form.get('eventId')) || null,
        title: String(form.get('title')).trim(),
        heldAt: seoulDateTimeToIso(date, time),
        durationMinutes: DEFAULT_DURATION,
        attendees: form.getAll('attendees').map(String),
        sendInvite: false,
      });
      router.push(`/meetings/${id}`);
    } catch {
      setError('회의를 만들지 못했습니다. 다시 시도해 주세요.');
    }
  }

  return (
    <div className="grid max-w-2xl gap-6">
      <h1>새 회의</h1>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <form onSubmit={onSubmit} className="grid gap-6">
        <div className="grid gap-2">
          <label htmlFor="meeting-event" className={LABEL}>
            행사
          </label>
          <select
            id="meeting-event"
            name="eventId"
            // 행사 목록이 늦게 오므로 도착하면 다시 그려 미리 고른 행사를 적용한다.
            key={events.data ? 'loaded' : 'loading'}
            defaultValue={eventId}
            className="h-9 rounded-[4px] border border-border bg-sheet px-3 text-[15px]"
          >
            <option value="">일반 회의</option>
            {events.data?.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-2">
          <label htmlFor="meeting-title" className={LABEL}>
            제목
          </label>
          <Input id="meeting-title" name="title" required />
        </div>
        <div className="grid gap-2">
          <label htmlFor="meeting-held-at" className={LABEL}>
            일시
          </label>
          <Input
            id="meeting-held-at"
            name="heldAt"
            type="datetime-local"
            required
            className="w-fit font-mono"
          />
        </div>
        <fieldset className="grid gap-2 border-t border-line pt-6">
          <legend className={`${LABEL} float-left mb-2 w-full`}>참석자</legend>
          {settings.isError && (
            <ErrorText role="alert">참석자 목록을 불러오지 못했습니다.</ErrorText>
          )}
          {settings.data?.allowlist.map((email) => (
            <label key={email} className="flex cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="attendees"
                value={email}
                className="size-[18px] accent-ink"
              />
              {email}
            </label>
          ))}
        </fieldset>
        <div className="border-t border-line pt-5">
          <Button type="submit">회의 만들기</Button>
        </div>
      </form>
    </div>
  );
}
