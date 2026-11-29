import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { canEditBlock, LOCK_MS } from '../model/lock';
import {
  type Block,
  blockSchema,
  type Meeting,
  meetingSchema,
  type SectionKey,
} from '../model/schema';

/** `eventId`가 같은 회의을 구독한다. 문서가 스키마에 맞지 않으면 `onError`로 알린다. */
export function subscribeMeetings(
  filter: { eventId: string },
  onData: (data: Meeting[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(getDb(), 'meetings'), where('eventId', '==', filter.eventId)),
    (snap) => {
      try {
        onData(snap.docs.map((d) => meetingSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** `heldAt`이 `range`(`YYYY-MM-DD`, `to`는 제외)에 드는 회의를 구독한다. */
export function subscribeMeetingsBetween(
  range: { from: string; to: string },
  onData: (data: Meeting[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(
      collection(getDb(), 'meetings'),
      where('heldAt', '>=', range.from),
      where('heldAt', '<', range.to),
    ),
    (snap) => {
      try {
        onData(snap.docs.map((d) => meetingSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 모든 회의를 `heldAt` 최근순으로 구독한다. */
export function subscribeAllMeetings(
  onData: (data: Meeting[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(getDb(), 'meetings'), orderBy('heldAt', 'desc')),
    (snap) => {
      try {
        onData(snap.docs.map((d) => meetingSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

type OnData<T> = (data: T) => void;
type OnError = (e: Error) => void;

/** 문서가 없으면 `null`. */
export function subscribeMeeting(id: string, onData: OnData<Meeting | null>, onError: OnError) {
  return onSnapshot(
    doc(getDb(), 'meetings', id),
    (snap) => {
      try {
        onData(snap.exists() ? meetingSchema.parse({ ...snap.data(), id: snap.id }) : null);
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

export function subscribeBlocks(meetingId: string, onData: OnData<Block[]>, onError: OnError) {
  return onSnapshot(
    query(collection(getDb(), 'meetings', meetingId, 'blocks'), orderBy('order')),
    (snap) => {
      try {
        onData(snap.docs.map((d) => blockSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

export async function createMeeting(input: Omit<Meeting, 'id' | 'status'>): Promise<string> {
  const ref = await addDoc(collection(getDb(), 'meetings'), { ...input, status: 'open' });
  return ref.id;
}

export async function addBlock(
  meetingId: string,
  section: SectionKey,
  email: string,
): Promise<string> {
  const block: Omit<Block, 'id'> = {
    section,
    order: Date.now(),
    text: '',
    authorEmail: email,
    updatedAt: Date.now(),
    editingBy: null,
    editingUntil: null,
  };
  const ref = await addDoc(collection(getDb(), 'meetings', meetingId, 'blocks'), block);
  return ref.id;
}

/** 잠기지 않은 새 블록을 한 batch로 덧붙인다. */
export async function addTextBlocks(
  meetingId: string,
  section: SectionKey,
  texts: string[],
  email: string,
): Promise<void> {
  const batch = writeBatch(getDb());
  const now = Date.now();
  texts.forEach((text, i) => {
    const block: Omit<Block, 'id'> = {
      section,
      order: now + i,
      text,
      authorEmail: email,
      updatedAt: now,
      editingBy: null,
      editingUntil: null,
    };
    batch.set(doc(collection(getDb(), 'meetings', meetingId, 'blocks')), block);
  });
  await batch.commit();
}

const blockRef = (meetingId: string, blockId: string) =>
  doc(getDb(), 'meetings', meetingId, 'blocks', blockId);

/** 트랜잭션 안에서 잠겨 있지 않은지 확인하고 잠근다. 다른 사람이 편집 중이면 `false`. */
export function claimBlock(meetingId: string, blockId: string, email: string): Promise<boolean> {
  const ref = blockRef(meetingId, blockId);
  return runTransaction(getDb(), async (tx) => {
    const block = blockSchema.parse({ ...(await tx.get(ref)).data(), id: blockId });
    const now = Date.now();
    if (!canEditBlock(block, email, now)) return false;
    tx.update(ref, { editingBy: email, editingUntil: now + LOCK_MS });
    return true;
  });
}

/** 본인이 잠금을 쥐고 있을 때만 저장한다. 잠금을 잃었으면 쓰지 않고 `false`. */
export function saveBlockText(
  meetingId: string,
  blockId: string,
  text: string,
  email: string,
): Promise<boolean> {
  const ref = blockRef(meetingId, blockId);
  return runTransaction(getDb(), async (tx) => {
    const data = (await tx.get(ref)).data();
    if (data?.editingBy !== email || (data.editingUntil ?? 0) < Date.now()) return false;
    tx.update(ref, { text, authorEmail: email, updatedAt: Date.now() });
    return true;
  });
}

/** 본인이 잠근 블록만 푼다. */
export function releaseBlock(meetingId: string, blockId: string, email: string): Promise<void> {
  const ref = blockRef(meetingId, blockId);
  return runTransaction(getDb(), async (tx) => {
    if ((await tx.get(ref)).data()?.editingBy === email) {
      tx.update(ref, { editingBy: null, editingUntil: null });
    }
  });
}
