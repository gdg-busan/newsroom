import { seoulDate, seoulWeekRange } from '@/shared/lib/date';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 서울 날짜(`YYYY-MM-DD`)에 `days`일을 더한다. 서울은 일광절약시간이 없다. */
export function addSeoulDays(date: string, days: number): string {
  return seoulDate(new Date(Date.parse(`${date}T00:00:00+09:00`) + days * DAY_MS).toISOString());
}

/** 오늘 화면이 읽는 기간. `to`는 모두 제외 경계다. */
export function todayRanges(now: Date) {
  const today = seoulDate(now.toISOString());
  return {
    today,
    week: { from: seoulWeekRange(now).start, to: addSeoulDays(seoulWeekRange(now).end, 1) },
    events: { from: today, to: addSeoulDays(today, 31) },
    meetings: { from: today, to: addSeoulDays(today, 8) },
  };
}

/** 월 한도의 이 비율부터 경고한다. */
export const USAGE_WARN_RATIO = 0.8;
/** 생성 실패를 이 기간만 알린다. */
export const FAILURE_WINDOW_MS = 7 * DAY_MS;

export const isUsageNearCap = (spentUsd: number, capUsd: number) =>
  capUsd > 0 && spentUsd >= capUsd * USAGE_WARN_RATIO;

/** 최근 7일 안에 실패한 글인지. 고친 시각이 없는 예전 글은 만든 시각을 쓴다. */
export function failedRecently(
  post: { status: string; updatedAt: string | null; createdAt: string },
  now: Date,
): boolean {
  if (post.status !== 'failed') return false;
  const at = Date.parse(post.updatedAt ?? post.createdAt);
  return !Number.isNaN(at) && now.getTime() - at <= FAILURE_WINDOW_MS;
}
