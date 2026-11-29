'use client';

import { useQuery } from '@tanstack/react-query';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import { DEFAULT_DURATION, MEETING_DURATIONS, type MeetingCalendar } from '@/entities/meeting';
import { getSettings } from '@/entities/settings';
import { seoulDateTimeToIso } from '@/shared/lib/date';
import { useGoogleConnection } from '@/shared/lib/google';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { createMeetingRequest } from '../api/meeting-client';

const LABEL = 'text-[13px] font-semibold';

type Duration = (typeof MEETING_DURATIONS)[number];

const DURATION_LABELS: Record<Duration, string> = {
  30: '30분',
  60: '1시간',
  90: '1시간 30분',
  120: '2시간',
};

export type MeetingFormProps = {
  /** 미리 고를 행사(행사 상세의 「새 회의」). */
  defaultEventId?: string;
  /** 미리 채울 날짜 `YYYY-MM-DD`(달력). 형식이 다르면 무시한다. */
  defaultDate?: string;
  /** 이동·닫기는 부르는 쪽이 정한다. 초대가 실패해도 회의는 만들어졌으므로 부른다. */
  onCreated: (r: { id: string; calendar: MeetingCalendar | null }) => void;
};

export function MeetingForm({ defaultEventId = '', defaultDate, onCreated }: MeetingFormProps) {
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const connection = useGoogleConnection();
  const [duration, setDuration] = useState<Duration>(DEFAULT_DURATION);
  const [invite, setInvite] = useState(true);
  const [attendees, setAttendees] = useState<string[]>([]);
  const allRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  // 상태를 모르면(불러오는 중·실패) 막지 않는다. 서버가 연결을 다시 확인해 `calendar.reason`으로 알린다.
  const blocked = !connection.data
    ? ''
    : !connection.data.connected
      ? 'Google Calendar가 연결되지 않아 초대를 보낼 수 없습니다.'
      : connection.data.needsReauth
        ? 'Google Calendar 연결이 끊겨 초대를 보낼 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.'
        : '';
  const allowlist = settings.data?.allowlist ?? [];
  const picked = allowlist.filter((email) => attendees.includes(email));
  const allPicked = allowlist.length > 0 && picked.length === allowlist.length;
  const somePicked = picked.length > 0 && !allPicked;
  // `indeterminate`는 속성이 아니라 DOM 프로퍼티라 직접 맞춘다.
  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = somePicked;
  }, [somePicked]);
  const date = defaultDate && /^\d{4}-\d{2}-\d{2}$/.test(defaultDate) ? defaultDate : '';

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError('');
    setPending(true);
    const form = new FormData(e.currentTarget);
    try {
      const out = await createMeetingRequest({
        eventId: String(form.get('eventId')) || null,
        title: String(form.get('title')).trim(),
        heldAt: seoulDateTimeToIso(String(form.get('date')), String(form.get('time'))),
        durationMinutes: duration,
        attendees: picked,
        sendInvite: invite && !blocked,
      });
      onCreated(out);
    } catch {
      setError('회의를 만들지 못했습니다. 다시 시도해 주세요.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid grid-cols-1 gap-6">
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <div className="grid gap-2">
        <label htmlFor="meeting-event" className={LABEL}>
          행사
        </label>
        <select
          id="meeting-event"
          name="eventId"
          // 행사 목록이 늦게 오므로 도착하면 다시 그려 미리 고른 행사를 적용한다.
          key={events.data ? 'loaded' : 'loading'}
          defaultValue={defaultEventId}
          className="h-9 w-full min-w-0 rounded-[4px] border border-border bg-sheet px-3 text-[15px]"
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
      <div className="flex flex-wrap gap-4">
        <div className="grid gap-2">
          <label htmlFor="meeting-date" className={LABEL}>
            날짜
          </label>
          <Input
            id="meeting-date"
            name="date"
            type="date"
            required
            defaultValue={date}
            className="w-fit font-mono"
          />
        </div>
        <div className="grid gap-2">
          <label htmlFor="meeting-time" className={LABEL}>
            시각
          </label>
          <Input id="meeting-time" name="time" type="time" required className="w-fit font-mono" />
        </div>
        <div className="grid gap-2">
          <label htmlFor="meeting-duration" className={LABEL}>
            길이
          </label>
          <Select
            value={String(duration)}
            onValueChange={(v) =>
              setDuration(MEETING_DURATIONS.find((d) => String(d) === v) ?? DEFAULT_DURATION)
            }
          >
            <SelectTrigger id="meeting-duration">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MEETING_DURATIONS.map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {DURATION_LABELS[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <fieldset className="grid gap-2 border-t border-line pt-6">
        <legend className={`${LABEL} float-left mb-2 w-full`}>참석자</legend>
        {settings.isError && <ErrorText role="alert">참석자 목록을 불러오지 못했습니다.</ErrorText>}
        {allowlist.length > 0 && (
          <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <input
              ref={allRef}
              type="checkbox"
              checked={allPicked}
              onChange={(e) => setAttendees(e.target.checked ? allowlist : [])}
              className="size-[18px] accent-ink"
            />
            전체 선택
          </label>
        )}
        {allowlist.map((email) => (
          <label key={email} className="flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="attendees"
              value={email}
              checked={attendees.includes(email)}
              onChange={(e) =>
                setAttendees((prev) =>
                  e.target.checked ? [...prev, email] : prev.filter((x) => x !== email),
                )
              }
              className="size-[18px] accent-ink"
            />
            {email}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-1.5">
        <div className="flex items-center gap-2">
          <Checkbox
            id="meeting-invite"
            checked={invite && !blocked}
            disabled={!!blocked}
            onCheckedChange={(on) => setInvite(on === true)}
          />
          <Label htmlFor="meeting-invite" className="text-sm font-normal">
            Google Calendar로 초대 보내기
          </Label>
        </div>
        {blocked && <p className="text-[13px] text-muted">{blocked}</p>}
      </div>
      <div className="border-t border-line pt-5">
        <Button type="submit" disabled={pending}>
          회의 만들기
        </Button>
      </div>
    </form>
  );
}
