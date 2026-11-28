'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createEvent, type Event, subscribeEvents } from '@/entities/event';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';

export function EventsListPage() {
  const router = useRouter();
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const [error, setError] = useState('');

  async function onCreate() {
    setError('');
    try {
      router.push(`/events/${await createEvent('새 행사')}`);
    } catch {
      setError('행사를 만들지 못했습니다. 다시 시도해 주세요.');
    }
  }

  return (
    <div className="grid gap-4">
      <h1>행사</h1>
      <div>
        <Button type="button" onClick={onCreate}>
          새 행사
        </Button>{' '}
        <Link href="/meetings/new">새 회의</Link>
      </div>
      {error && <p role="alert">{error}</p>}
      {events.isError ? (
        <p role="alert">행사 목록을 불러오지 못했습니다.</p>
      ) : events.isPending ? (
        <p>불러오는 중입니다.</p>
      ) : events.data.length === 0 ? (
        <p>행사가 없습니다.</p>
      ) : (
        <ul>
          {events.data.map((e) => (
            <li key={e.id}>
              <Link href={`/events/${e.id}`}>{e.title}</Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
