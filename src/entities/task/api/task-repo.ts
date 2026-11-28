import {
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { type Task, taskSchema } from '../model/schema';

/** `eventId`가 같은 할 일을 구독한다(일반 회의는 `null`). */
export function subscribeTasks(
  eventId: string | null,
  onData: (data: Task[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(getDb(), 'tasks'), where('eventId', '==', eventId)),
    (snap) => {
      try {
        onData(snap.docs.map((d) => taskSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 모든 할 일을 구독한다. 회의별 개수처럼 전체가 필요할 때 쓴다. */
export function subscribeAllTasks(onData: (data: Task[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    collection(getDb(), 'tasks'),
    (snap) => {
      try {
        onData(snap.docs.map((d) => taskSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

export async function createTasks(tasks: Omit<Task, 'id'>[]): Promise<void> {
  const batch = writeBatch(getDb());
  for (const t of tasks) batch.set(doc(collection(getDb(), 'tasks')), t);
  await batch.commit();
}

export function setTaskStatus(id: string, status: Task['status']): Promise<void> {
  return updateDoc(doc(getDb(), 'tasks', id), { status });
}

/** 이 회의로 넘겼다고 기록한다. */
export function carryTask(id: string, meetingId: string): Promise<void> {
  return updateDoc(doc(getDb(), 'tasks', id), { carriedFrom: arrayUnion(meetingId) });
}
