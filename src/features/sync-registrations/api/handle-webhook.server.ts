import { createHash } from 'node:crypto';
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
const MAX_DELIVERY_ID_LENGTH = 128;

type Deps = {
  findEventByTicketaId: (id: string) => Promise<Event | null>;
  /** 처음 보는 전달이면 기록하고 `true`, 이미 있으면 `false`. */
  claimDelivery: (key: string) => Promise<boolean>;
  /** 처리에 실패했을 때 기록을 지워 재전송을 다시 처리하게 한다. */
  releaseDelivery: (key: string) => Promise<void>;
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
 * 던지지 않는다. `failed`면 호출한 쪽이 5xx로 돌려 티켓타코가 다시 보내게 하고,
 * 그래도 놓친 변경은 하루 한 번 동기화가 메운다.
 * 전달 id는 해시해 문서 id와 로그에 쓴다. 로그에는 전달 id·행사 id·결과만 남긴다.
 */
export async function handleWebhook(
  { deliveryId, body }: { deliveryId: string | null; body: unknown },
  deps: Deps,
): Promise<WebhookOutcome> {
  const isTest =
    typeof body === 'object' && body !== null && (body as { test?: unknown }).test === true;
  if (isTest) return 'test';
  const ticketaEventId = eventIdOf(body);
  if (!ticketaEventId || !deliveryId || deliveryId.length > MAX_DELIVERY_ID_LENGTH)
    return 'ignored';
  const key = createHash('sha256').update(deliveryId).digest('hex');
  const tag = `delivery=${key.slice(0, 16)} event=${ticketaEventId}`;
  let claimed = false;
  try {
    const event = await deps.findEventByTicketaId(ticketaEventId);
    if (!event) return logged(tag, 'not-linked');
    if (!(await deps.claimDelivery(key))) return logged(tag, 'duplicate');
    claimed = true;
    return logged(tag, await syncEvent(deps, event));
  } catch (e) {
    if (claimed) await deps.releaseDelivery(key).catch(() => {});
    console.error(`티켓타코 웹훅 실패 ${tag} ${e instanceof Error ? e.name : 'unknown'}`);
    return 'failed';
  }
}

function logged(tag: string, outcome: WebhookOutcome): WebhookOutcome {
  console.log(`티켓타코 웹훅 ${tag} ${outcome}`);
  return outcome;
}

/** 실제 Firestore·티켓타코·GitHub에 연결한 의존성. */
export function webhookDeps(
  apiKey: string,
  db: Firestore,
  /** 생성은 GitHub Actions에서 한다. 이 요청 안에서 Claude를 부르지 않는다. 슬라이스 간 import를 피해 호출한 쪽이 넘긴다. */
  requestReminder: (eventId: string) => Promise<void>,
  /** 응답 마감 시각(epoch ms). 티켓타코 호출에 적용한다. */
  deadline: number,
): Deps {
  const client = createTicketaClient({ apiKey, fetch, deadline });
  return {
    findEventByTicketaId: async (id) => {
      const snap = await db.collection('events').where('ticketa.eventId', '==', id).limit(1).get();
      const doc = snap.docs[0];
      return doc ? eventSchema.parse({ ...doc.data(), id: doc.id }) : null;
    },
    releaseDelivery: async (key) => {
      await db.doc(`webhookDeliveries/${key}`).delete();
    },
    claimDelivery: (key) =>
      db.runTransaction(async (tx) => {
        const ref = db.doc(`webhookDeliveries/${key}`);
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
