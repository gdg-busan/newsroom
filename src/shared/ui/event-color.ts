/** GDG Community Kit의 4색 × 3톤. 행사마다 한 색을 정한다. */
export const EVENT_COLORS = ['blue', 'green', 'yellow', 'red'] as const;
export type EventColor = (typeof EVENT_COLORS)[number];

export const EVENT_COLOR_LABELS: Record<EventColor, string> = {
  blue: 'Blue',
  green: 'Green',
  yellow: 'Yellow',
  red: 'Red',
};

/** core: 행사 제목 위 4px 선, halftone: 카드 슬러그·쪽 번호, pastel: 행사 표지·달력 띠. */
export const EVENT_TONES: Record<EventColor, { core: string; halftone: string; pastel: string }> = {
  blue: { core: '#4285F4', halftone: '#57CAFF', pastel: '#C3ECF6' },
  green: { core: '#34A853', halftone: '#5CDB6D', pastel: '#CCF6C5' },
  yellow: { core: '#F9AB00', halftone: '#FFD427', pastel: '#FFE7A5' },
  red: { core: '#EA4335', halftone: '#FF7DAF', pastel: '#F8D8D8' },
};

/** 빌더 노트(기술 소식) 색. */
export const NEWS_COLOR: EventColor = 'green';
