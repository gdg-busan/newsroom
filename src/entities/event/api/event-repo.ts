import { collection, doc, getDoc, onSnapshot, orderBy, query, setDoc } from 'firebase/firestore';
import { nowSeoulIso } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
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

/** 모든 공개 정보가 빈 값·미확정인 행사를 만들고 id를 돌려준다. */
export async function createEvent(title: string): Promise<string> {
  const ref = doc(collection(getDb(), 'events'));
  const event: Omit<Event, 'id'> = {
    title,
    status: 'planning',
    color: 'blue',
    public: Object.fromEntries(
      PUBLIC_FIELD_KEYS.map((k) => [k, { value: '', confirmed: false }]),
    ) as Event['public'],
    ticketa: { eventId: null, registeredCount: null, syncedAt: null },
    purpose: '',
    retro: '',
    surveySummary: '',
    createdAt: nowSeoulIso(),
  };
  await setDoc(ref, event);
  return ref.id;
}
