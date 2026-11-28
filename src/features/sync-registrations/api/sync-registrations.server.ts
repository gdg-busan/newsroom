import { type Event, parseCapacity, shouldDraftDeadlineReminder } from '@/entities/event';

type Deps = {
  listEvents: () => Promise<Event[]>;
  /** 취소되지 않은 티켓 수. 숫자만 받는다. */
  countActiveTickets: (ticketaEventId: string) => Promise<number>;
  savePatch: (eventId: string, patch: { ticketa: Event['ticketa'] }) => Promise<void>;
  hasReminderPost: (eventId: string) => Promise<boolean>;
  requestReminder: (eventId: string) => Promise<void>;
  now: () => string;
};

export type SyncOutcome = 'synced' | 'not-linked' | 'reminder-requested';

/** 연결된 진행 중 행사 하나의 인원을 다시 세어 `ticketa`만 갱신한다. 던지면 호출한 쪽이 처리한다. */
export async function syncEvent(
  deps: Omit<Deps, 'listEvents'>,
  event: Event,
): Promise<SyncOutcome> {
  const ticketaId = event.ticketa.eventId;
  if (!ticketaId || event.status === 'done') return 'not-linked';
  const registeredCount = await deps.countActiveTickets(ticketaId);
  await deps.savePatch(event.id, {
    ticketa: { eventId: ticketaId, registeredCount, syncedAt: deps.now() },
  });
  const wanted = shouldDraftDeadlineReminder({
    registeredCount,
    // 공개 확정된 정원만 쓴다. 미확정 값으로는 자동 초안을 만들지 않는다.
    capacity: event.public.capacity.confirmed ? parseCapacity(event.public.capacity.value) : null,
    hasReminderPost: await deps.hasReminderPost(event.id),
  });
  if (!wanted) return 'synced';
  await deps.requestReminder(event.id);
  return 'reminder-requested';
}

/** `ticketa.eventId`가 이 id인 행사 하나를 동기화한다. 연결된 행사가 없으면 아무것도 쓰지 않는다. */
export async function syncOneEvent(
  deps: Omit<Deps, 'listEvents'> & { findEventByTicketaId: (id: string) => Promise<Event | null> },
  ticketaEventId: string,
): Promise<SyncOutcome> {
  const event = await deps.findEventByTicketaId(ticketaEventId);
  return event ? syncEvent(deps, event) : 'not-linked';
}

/**
 * 티켓타코에 연결된 진행 중 행사의 신청 인원을 세어 `ticketa`만 갱신한다.
 * 한 행사가 실패해도 나머지는 계속한다. 로그에는 행사 id만 남기고 오류 내용은 남기지 않는다.
 */
export async function syncRegistrations(
  deps: Deps,
): Promise<{ synced: number; remindersRequested: number; failed: number }> {
  let synced = 0;
  let remindersRequested = 0;
  const failed: string[] = [];

  for (const event of await deps.listEvents()) {
    let saved = false;
    try {
      const outcome = await syncEvent(
        {
          ...deps,
          savePatch: async (id, patch) => {
            await deps.savePatch(id, patch);
            saved = true;
          },
        },
        event,
      );
      if (outcome === 'reminder-requested') remindersRequested += 1;
    } catch {
      failed.push(event.id);
    }
    // 리마인드 요청이 실패해도 인원 저장이 끝났으면 동기화로 센다.
    if (saved) synced += 1;
  }
  if (failed.length) console.error(`티켓타코 동기화 실패 ${failed.length}건: ${failed.join(', ')}`);
  return { synced, remindersRequested, failed: failed.length };
}
