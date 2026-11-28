import { TZDate } from '@date-fns/tz';
import { addDays, differenceInCalendarDays, endOfWeek, format, startOfWeek } from 'date-fns';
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

/** 서울 기준 오늘(YYYY-MM-DD). */
export const seoulToday = (): string => seoulDate(nowSeoulIso());

/** YYYY-MM-DD에 `days`일을 더한다(음수는 앞). */
export function addSeoulDays(date: string, days: number): string {
  return format(addDays(new TZDate(`${date}T00:00:00+09:00`, SEOUL), days), DAY);
}

/** `to - from` 일수(둘 다 YYYY-MM-DD). */
export function seoulDaysBetween(from: string, to: string): number {
  return differenceInCalendarDays(
    new TZDate(`${to}T00:00:00+09:00`, SEOUL),
    new TZDate(`${from}T00:00:00+09:00`, SEOUL),
  );
}

/** 실제로 있는 날짜인 YYYY-MM-DD인지. */
export function isDateString(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
