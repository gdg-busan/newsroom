import { seoulMonthKey } from '@/shared/lib/date';
import type { UsageKind, UsageLog } from './usage';

/** 서울 기준 이번 달 로그만 합산한다. */
export function monthSpentUsd(logs: UsageLog[], now: Date): number {
  const month = seoulMonthKey(now.toISOString());
  return logs.filter((l) => seoulMonthKey(l.at) === month).reduce((sum, l) => sum + l.costUsd, 0);
}

/** 소식 글은 한도의 80%에서 멈춰 행사 글 몫을 남긴다. */
export function canRun(kind: UsageKind, spentUsd: number, capUsd: number): boolean {
  return spentUsd < (kind === 'news' ? capUsd * 0.8 : capUsd);
}
