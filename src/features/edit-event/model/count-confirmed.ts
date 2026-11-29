import { type Event, PUBLIC_FIELD_KEYS } from '@/entities/event';

/** 공개 정보 중 확정한 항목 수와 전체 항목 수. */
export function countConfirmed(publicInfo: Event['public']): { confirmed: number; total: number } {
  return {
    confirmed: PUBLIC_FIELD_KEYS.filter((k) => publicInfo[k].confirmed).length,
    total: PUBLIC_FIELD_KEYS.length,
  };
}
