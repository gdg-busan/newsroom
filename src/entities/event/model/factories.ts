import { type Event, PUBLIC_FIELD_KEYS, type PublicField, type PublicFieldKey } from './schema';

/** 테스트용 행사. 공개 필드는 모두 빈 값·미확인이다. */
export function makeEvent(
  publicOverrides: Partial<Record<PublicFieldKey, Partial<PublicField>>> = {},
  rest: Partial<Omit<Event, 'public'>> = {},
): Event {
  const pub = Object.fromEntries(
    PUBLIC_FIELD_KEYS.map((k) => [k, { value: '', confirmed: false, ...publicOverrides[k] }]),
  ) as Event['public'];
  return {
    id: 'e1',
    title: '테스트 행사',
    status: 'planning',
    color: 'blue',
    cardTheme: 'buildWithAi',
    public: pub,
    ticketa: { eventId: null, registeredCount: null, syncedAt: null },
    review: { albumUrl: '', sheetUrl: '', photoCardSizes: [] },
    purpose: '',
    retro: '',
    surveySummary: '',
    createdAt: '2026-01-01T00:00:00+09:00',
    ...rest,
  };
}
