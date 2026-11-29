import { confirmedPublicInfo, type Event } from '@/entities/event/@x/post';
import { eventDashboard, type Survey } from '@/entities/survey/@x/post';
import { isDateString } from '@/shared/lib/date';
import { type Post, standaloneLabel } from './schema';

/** 카드의 사실 칸. 공개 확정 정보·설문·티켓타코 값만 담고, 없는 값은 비운다(명세 §5.3). */
export type CardFacts = {
  year?: string;
  dateLine?: string;
  timeLine?: string;
  venue?: string;
  audience?: string;
  capacity?: string;
  signup?: { hasLink: boolean; closes?: string };
  dday?: number;
  eventName?: string;
  stats?: { label: string; value: string }[];
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** `2026-12-12` → `12월 12일 (토)`. 날짜 형식이 아니면 그대로 쓴다. */
function dateLine(value: string): string {
  if (!isDateString(value)) return value;
  const d = new Date(`${value}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 (${WEEKDAYS[d.getUTCDay()]})`;
}

function statsOf(survey: Survey | null, registeredCount: number | null) {
  const stats: { label: string; value: string }[] = [];
  if (registeredCount !== null) stats.push({ label: '신청', value: String(registeredCount) });
  if (survey && survey.responseCount > 0) {
    const { responseCount, kpis } = eventDashboard(survey);
    stats.push({ label: '설문 응답', value: String(responseCount) });
    if (kpis.overall !== null) stats.push({ label: '만족도 / 5', value: kpis.overall.toFixed(1) });
    if (kpis.revisit !== null)
      stats.push({ label: '재참여 의향', value: `${Math.round(kpis.revisit * 100)}%` });
  }
  return stats.length ? stats : undefined;
}

/** 카드에 그릴 사실. 행사 글은 확정된 공개 정보만, 행사 없는 글은 종류 이름만 쓴다. */
export function cardFacts(input: {
  event: Event | null;
  post: Post;
  survey: Survey | null;
  registeredCount: number | null;
}): CardFacts {
  const { event, post, survey, registeredCount } = input;
  if (post.kind !== 'event') return { eventName: standaloneLabel(post.kind) };
  const info = event ? confirmedPublicInfo(event) : {};
  const signup =
    info.signupUrl || info.signupCloses
      ? { hasLink: !!info.signupUrl, closes: info.signupCloses && dateLine(info.signupCloses) }
      : undefined;
  return {
    year: info.date && isDateString(info.date) ? info.date.slice(0, 4) : undefined,
    dateLine: info.date && dateLine(info.date),
    timeLine: info.startTime,
    venue: info.venue,
    audience: info.audience,
    capacity: info.capacity,
    signup,
    dday: post.countdownDay,
    eventName: info.name,
    stats: statsOf(survey, registeredCount),
  };
}
