import { computeSchedule, type Event } from '@/entities/event';
import type { EventStage } from '@/entities/post';
import type { AutoSchedule } from '@/entities/settings';
import { addSeoulDays, seoulDateTimeToIso } from '@/shared/lib/date';
import { awaitingPhotos } from '../model/awaiting-photos';

type Deps = {
  listEvents: () => Promise<Event[]>;
  autoSchedule: AutoSchedule;
  existingPostIds: (eventId: string) => Promise<Set<string>>;
  /** 행사의 후기 사진. 앨범 링크가 있는 행사만 읽는다. 없으면 사진을 기다리지 않는다. */
  listPhotos?: (eventId: string) => Promise<{ selectedOrder: number | null }[]>;
  /**
   * 글이 없을 때만 만들고 생성을 요청한다. 그사이 다른 쪽(「지금 만들기」, 80% 규칙)이 먼저 만들었으면 `exists`.
   * 슬라이스 간 import를 피해 호출한 쪽이 `markGenerating({ onlyIfMissing: true })`로 넘긴다.
   */
  request: (input: {
    eventId: string;
    stage: EventStage;
    day?: number;
    scheduledAt: string;
  }) => Promise<'requested' | 'exists'>;
};

/**
 * 켜진 단계 중 `예정일 - draftLeadDays <= today < 예정일`이고 글이 없는 것만 요청한다.
 * 그 구간에 있는데 만들지 않은 단계는 이유(`exists`·`needsConfirm`·`failed`)를 `skipped`에 남긴다.
 * 한 건이 실패해도 나머지를 계속한다. 게시는 하지 않는다(승인은 운영진이 한다).
 */
export async function planEventPosts(
  deps: Deps,
  today: string,
): Promise<{ requested: string[]; skipped: Record<string, string> }> {
  const auto = deps.autoSchedule;
  const requested: string[] = [];
  const skipped: Record<string, string> = {};
  for (const event of await deps.listEvents()) {
    const waiting =
      !!deps.listPhotos &&
      event.review.albumUrl.trim() !== '' &&
      awaitingPhotos(event, await deps.listPhotos(event.id));
    const rows = computeSchedule(event, auto, today, await deps.existingPostIds(event.id), {
      awaitingPhotos: waiting,
    });
    for (const row of rows) {
      const inWindow =
        !!row.dueDate &&
        addSeoulDays(row.dueDate, -auto.draftLeadDays) <= today &&
        today < row.dueDate;
      if (!row.enabled || !inWindow || !row.dueDate) continue;
      if (row.state !== 'due') {
        skipped[row.postId] = row.state;
        continue;
      }
      try {
        const out = await deps.request({
          eventId: event.id,
          stage: row.stage,
          ...(row.day !== undefined && { day: row.day }),
          scheduledAt: seoulDateTimeToIso(row.dueDate, auto.publishTime),
        });
        if (out === 'requested') requested.push(row.postId);
        else skipped[row.postId] = 'exists';
      } catch (e) {
        skipped[row.postId] = 'failed';
        console.error(
          `자동 일정 요청 실패 ${row.postId} ${e instanceof Error ? e.name : 'unknown'}`,
        );
      }
    }
  }
  return { requested, skipped };
}
