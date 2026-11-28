'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import { createMeeting } from '@/entities/meeting';
import { getSettings } from '@/entities/settings';
import { seoulDateTimeToIso } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

export function MeetingNewPage() {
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
      const id = await createMeeting({
        eventId: String(form.get('eventId')) || null,
        title: String(form.get('title')).trim(),
        heldAt: seoulDateTimeToIso(date, time),
        attendees: form.getAll('attendees').map(String),
      });
      router.push(`/meetings/${id}`);
    } catch {
      setError('회의를 만들지 못했습니다. 다시 시도해 주세요.');
    }
  }

  return (
    <div className="grid gap-4">
      <h1>새 회의</h1>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={onSubmit} className="grid gap-4">
        <div className="grid gap-1">
          <label htmlFor="meeting-event">행사</label>
          <select id="meeting-event" name="eventId" defaultValue="">
            <option value="">일반 회의</option>
            {events.data?.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1">
          <label htmlFor="meeting-title">제목</label>
          <Input id="meeting-title" name="title" required />
        </div>
        <div className="grid gap-1">
          <label htmlFor="meeting-held-at">일시</label>
          <Input id="meeting-held-at" name="heldAt" type="datetime-local" required />
        </div>
        <fieldset>
          <legend>참석자</legend>
          {settings.isError && <p role="alert">참석자 목록을 불러오지 못했습니다.</p>}
          {settings.data?.allowlist.map((email) => (
            <label key={email} className="flex gap-2">
              <input type="checkbox" name="attendees" value={email} />
              {email}
            </label>
          ))}
        </fieldset>
        <div>
          <Button type="submit">회의 만들기</Button>
        </div>
      </form>
    </div>
  );
}
