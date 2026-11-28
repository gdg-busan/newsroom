import { TZDate } from '@date-fns/tz';
import { endOfWeek, format, startOfWeek } from 'date-fns';
import { ko } from 'date-fns/locale';

export const SEOUL = 'Asia/Seoul';

const DAY = 'yyyy-MM-dd';

export function seoulDate(iso: string): string {
  return format(new TZDate(iso, SEOUL), DAY);
}

/** 헤더 날짜줄. 예: `2026.11.28 (토)` */
export function seoulDateLine(now: Date): string {
  return format(new TZDate(now, SEOUL), 'yyyy.MM.dd (EEE)', { locale: ko });
}

/** 서울 기준 `HH:mm`. */
export function seoulTime(iso: string): string {
  return format(new TZDate(iso, SEOUL), 'HH:mm');
}

export function seoulMonthKey(iso: string): string {
  return format(new TZDate(iso, SEOUL), 'yyyy-MM');
}

/** 월요일부터 일요일까지. */
export function seoulWeekRange(now: Date): { start: string; end: string } {
  const day = new TZDate(now, SEOUL);
  return {
    start: format(startOfWeek(day, { weekStartsOn: 1 }), DAY),
    end: format(endOfWeek(day, { weekStartsOn: 1 }), DAY),
  };
}

/** `date`는 YYYY-MM-DD, `time`은 HH:mm(서울 기준). */
export function seoulDateTimeToIso(date: string, time: string): string {
  return `${date}T${time}:00+09:00`;
}

export function nowSeoulIso(): string {
  return new TZDate(new Date(), SEOUL).toISOString();
}
