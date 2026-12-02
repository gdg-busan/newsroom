import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { nowSeoulIso } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
import type { EventSchedule } from '../model/schedule';
import {
  type Event,
  type EventOps,
  eventOpsSchema,
  eventSchema,
  PUBLIC_FIELD_KEYS,
} from '../model/schema';

type OnData<T> = (data: T) => void;
type OnError = (e: Error) => void;

export function subscribeEvents(onData: OnData<Event[]>, onError: OnError) {
  return onSnapshot(
    query(collection(getDb(), 'events'), orderBy('createdAt', 'desc')),
    (snap) => {
      try {
        onData(snap.docs.map((d) => eventSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 문서가 없으면 `null`. */
export function subscribeEvent(id: string, onData: OnData<Event | null>, onError: OnError) {
  return onSnapshot(
    doc(getDb(), 'events', id),
    (snap) => {
      try {
        onData(snap.exists() ? eventSchema.parse({ ...snap.data(), id: snap.id }) : null);
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 문서가 없으면 `null`. */
export async function getEvent(id: string): Promise<Event | null> {
  const snap = await getDoc(doc(getDb(), 'events', id));
  return snap.exists() ? eventSchema.parse({ ...snap.data(), id: snap.id }) : null;
}

export async function getEventOps(id: string): Promise<EventOps> {
  const snap = await getDoc(doc(getDb(), 'events', id, 'private', 'ops'));
  return snap.exists()
    ? eventOpsSchema.parse(snap.data())
    : { budget: '', contacts: '', notes: '' };
}

/** 모든 공개 정보가 빈 값·미확정인 행사를 만들고 id를 돌려준다. `schedule`은 지금 설정으로 만든 자동 일정이다. */
export async function createEvent(title: string, schedule: EventSchedule): Promise<string> {
  const ref = doc(collection(getDb(), 'events'));
  const event: Omit<Event, 'id'> = {
    title,
    status: 'planning',
    color: 'blue',
    cardTheme: 'buildWithAi',
    public: Object.fromEntries(
      PUBLIC_FIELD_KEYS.map((k) => [k, { value: '', confirmed: false }]),
    ) as Event['public'],
    ticketa: { eventId: null, registeredCount: null, syncedAt: null },
    review: { albumUrl: '', sheetUrl: '', photoCardSizes: [] },
    purpose: '',
    retro: '',
    surveySummary: '',
    createdAt: nowSeoulIso(),
    schedule,
  };
  await setDoc(ref, event);
  return ref.id;
}

/** 자동 일정만 바꾼다. 행사 폼 저장과 겹쳐도 다른 필드를 덮어쓰지 않는다. */
export async function saveSchedule(id: string, schedule: EventSchedule): Promise<void> {
  await updateDoc(doc(getDb(), 'events', id), { schedule });
}

/** 후기 사진 카드 묶음만 바꾼다. 행사 폼 저장과 겹쳐도 후기 링크를 덮어쓰지 않는다. */
export async function updateReviewPhotoCards(id: string, sizes: number[]): Promise<void> {
  await updateDoc(doc(getDb(), 'events', id), { 'review.photoCardSizes': sizes });
}
