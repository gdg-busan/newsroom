'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { type Event, getEventOps, subscribeEvent } from '@/entities/event';
import { type Meeting, subscribeMeetings } from '@/entities/meeting';
import { type Post, PostStatusTag, STAGE_LABELS, subscribePosts } from '@/entities/post';
import { EventForm, saveEvent } from '@/features/edit-event';
import { useFirestoreQuery } from '@/shared/lib/query';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_COLOR_LABELS, EVENT_TONES } from '@/shared/ui/event-color';

export function EventDetail({ id }: { id: string }) {
  const event = useFirestoreQuery<Event | null>(['events', id], (onData, onError) =>
    subscribeEvent(id, onData, onError),
  );
  const ops = useQuery({ queryKey: ['events', id, 'ops'], queryFn: () => getEventOps(id) });
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', { eventId: id }], (onData, onError) =>
    subscribeMeetings({ eventId: id }, onData, onError),
  );
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: id }], (onData, onError) =>
    subscribePosts({ eventId: id }, onData, onError),
  );
  const [announcement, setAnnouncement] = useState('');
  const [saveError, setSaveError] = useState('');

  if (event.isError) return <ErrorText role="alert">행사를 불러오지 못했습니다.</ErrorText>;
  if (event.isPending || ops.isPending) return <p>불러오는 중입니다.</p>;
  if (event.data === null) return <p>행사를 찾을 수 없습니다.</p>;
  const current = event.data;
  const tone = EVENT_TONES[current.color];

  return (
    <div className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
      <div className="grid content-start gap-10 lg:col-span-8">
        <div className="grid gap-2.5 border-t-4 pt-4" style={{ borderTopColor: tone.core }}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex h-6 items-center rounded-[4px] border px-2 text-xs font-semibold"
              style={{ backgroundColor: tone.pastel, borderColor: tone.core }}
            >
              {current.public.name.value || current.title}
            </span>
            <span className="font-mono text-[13px] text-muted">
              행사 색 {EVENT_COLOR_LABELS[current.color]}
            </span>
          </div>
          <h1>{current.title}</h1>
        </div>
        <div aria-live="polite" className="text-[13px] empty:hidden">
          {announcement}
        </div>
        {saveError && <ErrorText role="alert">{saveError}</ErrorText>}
        {ops.isError ? (
          <ErrorText role="alert">운영 정보를 불러오지 못했습니다.</ErrorText>
        ) : (
          <EventForm
            event={current}
            ops={ops.data}
            onSave={async (next, nextOps) => {
              setSaveError('');
              setAnnouncement('');
              try {
                const { recheckCount } = await saveEvent(current, next, nextOps);
                setAnnouncement(
                  recheckCount > 0
                    ? `게시글 ${recheckCount}건이 재확인 필요로 바뀌었습니다`
                    : '저장했습니다',
                );
              } catch {
                setSaveError('저장하지 못했습니다. 다시 시도해 주세요.');
              }
            }}
          />
        )}
      </div>

      <aside aria-label="행사 요약" className="grid content-start gap-10 lg:col-span-4 lg:pt-5">
        <section aria-labelledby="sec-meetings">
          <h2 id="sec-meetings" className="mb-2 text-base">
            회의
          </h2>
          {meetings.isError ? (
            <ErrorText role="alert">회의를 불러오지 못했습니다.</ErrorText>
          ) : meetings.data?.length ? (
            <ul>
              {meetings.data.map((m) => (
                <li key={m.id} className="border-t border-line py-3">
                  <Link href={`/meetings/${m.id}`}>{m.title}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">회의가 없습니다.</p>
          )}
        </section>

        <section aria-labelledby="sec-posts">
          <h2 id="sec-posts" className="mb-2 text-base">
            게시글
          </h2>
          {posts.isError ? (
            <ErrorText role="alert">게시글을 불러오지 못했습니다.</ErrorText>
          ) : posts.data?.length ? (
            <ul>
              {posts.data.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 border-t border-line py-3"
                >
                  <Link href={`/posts/${p.id}`}>{p.stage ? STAGE_LABELS[p.stage] : '게시글'}</Link>
                  <PostStatusTag status={p.status} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">게시글이 없습니다.</p>
          )}
        </section>
      </aside>
    </div>
  );
}
