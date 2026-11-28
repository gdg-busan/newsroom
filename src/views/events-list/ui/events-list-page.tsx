'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createEvent, type Event, initialSchedule, subscribeEvents } from '@/entities/event';
import { effectiveAutoSchedule, getSettings } from '@/entities/settings';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';

export function EventsListPage() {
  const router = useRouter();
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const [error, setError] = useState('');

  async function onCreate() {
    setError('');
    try {
      // 새 행사는 지금 설정의 자동 일정으로 시작한다. 설정을 나중에 바꿔도 이 행사의 일정은 그대로다.
      const schedule = initialSchedule(effectiveAutoSchedule(await getSettings()), true);
      router.push(`/events/${await createEvent('새 행사', schedule)}`);
    } catch {
      setError('행사를 만들지 못했습니다. 다시 시도해 주세요.');
    }
  }

  return (
    <div className="grid max-w-3xl gap-6">
      <h1>행사</h1>
      <div className="flex items-center gap-4">
        <Button type="button" onClick={onCreate}>
          새 행사
        </Button>
        <Link href="/meetings/new">새 회의</Link>
      </div>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {events.isError ? (
        <ErrorState
          title="행사 목록을 불러오지 못했습니다."
          onRetry={() => window.location.reload()}
        />
      ) : events.isPending ? (
        <Skeleton lines={4} />
      ) : events.data.length === 0 ? (
        <EmptyState
          title="아직 행사가 없습니다."
          description="행사를 만들면 모집 안내와 회고 글 일정을 이곳에서 관리합니다."
          action={
            <Button type="button" onClick={onCreate}>
              첫 행사 만들기
            </Button>
          }
        />
      ) : (
        <ul className="border-b border-line">
          {events.data.map((e) => (
            <li key={e.id} className="border-t border-line py-3">
              <Link href={`/events/${e.id}`} data-plain className="font-semibold hover:underline">
                {e.title}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
