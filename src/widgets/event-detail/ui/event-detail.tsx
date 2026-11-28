'use client';

import { useQuery } from '@tanstack/react-query';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import Link from 'next/link';
import { useState } from 'react';
import { type Event, getEventOps, subscribeEvent } from '@/entities/event';
import { type Meeting, meetingSchema } from '@/entities/meeting';
import { type Post, postSchema, STAGE_LABELS, STATUS_LABELS } from '@/entities/post';
import { EventForm, saveEvent } from '@/features/edit-event';
import { db } from '@/shared/lib/firebase';
import { useFirestoreQuery } from '@/shared/lib/query';

export function EventDetail({ id }: { id: string }) {
  const event = useFirestoreQuery<Event | null>(['events', id], (onData, onError) =>
    subscribeEvent(id, onData, onError),
  );
  const ops = useQuery({ queryKey: ['events', id, 'ops'], queryFn: () => getEventOps(id) });
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', { eventId: id }], (onData, onError) =>
    onSnapshot(
      query(collection(db, 'meetings'), where('eventId', '==', id)),
      (s) => onData(s.docs.map((d) => meetingSchema.parse({ ...d.data(), id: d.id }))),
      onError,
    ),
  );
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: id }], (onData, onError) =>
    onSnapshot(
      query(collection(db, 'posts'), where('eventId', '==', id)),
      (s) => onData(s.docs.map((d) => postSchema.parse({ ...d.data(), id: d.id }))),
      onError,
    ),
  );
  const [announcement, setAnnouncement] = useState('');
  const [saveError, setSaveError] = useState('');

  if (event.isError) return <p role="alert">행사를 불러오지 못했습니다.</p>;
  if (event.isPending || ops.isPending) return <p>불러오는 중입니다.</p>;
  if (event.data === null) return <p>행사를 찾을 수 없습니다.</p>;
  const current = event.data;

  return (
    <div className="grid gap-8">
      <h1>{current.title}</h1>
      <div aria-live="polite">{announcement}</div>
      {saveError && <p role="alert">{saveError}</p>}
      {ops.isError ? (
        <p role="alert">운영 정보를 불러오지 못했습니다.</p>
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

      <section aria-labelledby="sec-meetings">
        <h2 id="sec-meetings">회의</h2>
        {meetings.data?.length ? (
          <ul>
            {meetings.data.map((m) => (
              <li key={m.id}>
                <Link href={`/meetings/${m.id}`}>{m.title}</Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>회의가 없습니다.</p>
        )}
      </section>

      <section aria-labelledby="sec-posts">
        <h2 id="sec-posts">게시글</h2>
        {posts.data?.length ? (
          <ul>
            {posts.data.map((p) => (
              <li key={p.id}>
                <Link href={`/posts/${p.id}`}>
                  {p.stage ? STAGE_LABELS[p.stage] : '게시글'} ({STATUS_LABELS[p.status]})
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p>게시글이 없습니다.</p>
        )}
      </section>
    </div>
  );
}
