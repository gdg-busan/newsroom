import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { type Event, eventSchema } from '@/entities/event';
import { nowSeoulIso } from '@/shared/lib/date';
import { createTicketaClient } from '@/shared/lib/ticketa/client.server';
import { hasReminderPost } from './reminder-post.server';
import { type SyncOutcome, syncEvent } from './sync-registrations.server';

/**
 * 웹훅 본문에서 행사 id를 읽는 경로. 모든 이벤트 객체(Order·Ticket·Entry)가 `event_id`를 가진다.
 * 출처: https://business.ticketa.co/developer/references/objects (2026-11-28 확인). 다르면 여기만 고친다.
 */
export const WEBHOOK_EVENT_ID_PATH = ['data', 'event_id'] as const;
const DELIVERY_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

type Deps = {
  findEventByTicketaId: (id: string) => Promise<Event | null>;
  /** 처음 보는 전달이면 기록하고 `true`, 이미 있으면 `false`. */
  claimDelivery: (deliveryId: string) => Promise<boolean>;
  countActiveTickets: (ticketaEventId: string) => Promise<number>;
  savePatch: (eventId: string, patch: { ticketa: Event['ticketa'] }) => Promise<void>;
  hasReminderPost: (eventId: string) => Promise<boolean>;
  requestReminder: (eventId: string) => Promise<void>;
  now: () => string;
};

export type WebhookOutcome = SyncOutcome | 'test' | 'ignored' | 'duplicate' | 'failed';

function eventIdOf(body: unknown): string | null {
  let cur: unknown = body;
  for (const key of WEBHOOK_EVENT_ID_PATH) {
    if (typeof cur !== 'object' || cur === null) return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === 'string' && cur ? cur : null;
}

/**
 * 웹훅 한 건을 처리한다. 본문은 행사 id만 읽고 인원은 API로 다시 센다.
 * 던지지 않는다(티켓타코가 재전송하지 않도록 항상 받고, 놓친 것은 하루 한 번 동기화가 메운다).
 * 로그에는 전달 id·행사 id·결과만 남긴다.
 */
export async function handleWebhook(
  { deliveryId, body }: { deliveryId: string | null; body: unknown },
  deps: Deps,
): Promise<WebhookOutcome> {
  const isTest =
    typeof body === 'object' && body !== null && (body as { test?: unknown }).test === true;
  if (isTest) return 'test';
  const ticketaEventId = eventIdOf(body);
  if (!ticketaEventId || !deliveryId || !DELIVERY_ID_PATTERN.test(deliveryId)) return 'ignored';
  try {
    const event = await deps.findEventByTicketaId(ticketaEventId);
    if (!event) return 'not-linked';
    if (!(await deps.claimDelivery(deliveryId))) return 'duplicate';
    return await syncEvent(deps, event);
  } catch (e) {
    console.error(
      `티켓타코 웹훅 실패 delivery=${deliveryId} event=${ticketaEventId} ${e instanceof Error ? e.name : 'unknown'}`,
    );
    return 'failed';
  }
}

/** 실제 Firestore·티켓타코·GitHub에 연결한 의존성. */
export function webhookDeps(
  apiKey: string,
  db: Firestore,
  /** 생성은 GitHub Actions에서 한다. 이 요청 안에서 Claude를 부르지 않는다. 슬라이스 간 import를 피해 호출한 쪽이 넘긴다. */
  requestReminder: (eventId: string) => Promise<void>,
): Deps {
  const client = createTicketaClient({ apiKey, fetch });
  return {
    findEventByTicketaId: async (id) => {
      const snap = await db.collection('events').where('ticketa.eventId', '==', id).limit(1).get();
      const doc = snap.docs[0];
      return doc ? eventSchema.parse({ ...doc.data(), id: doc.id }) : null;
    },
    claimDelivery: (deliveryId) =>
      db.runTransaction(async (tx) => {
        const ref = db.doc(`webhookDeliveries/${deliveryId}`);
        if ((await tx.get(ref)).exists) return false;
        tx.set(ref, { receivedAt: FieldValue.serverTimestamp() });
        return true;
      }),
    countActiveTickets: client.countActiveTickets,
    savePatch: async (eventId, patch) => {
      await db.doc(`events/${eventId}`).update(patch);
    },
    hasReminderPost: (eventId) => hasReminderPost(db, eventId),
    requestReminder,
    now: nowSeoulIso,
  };
}
