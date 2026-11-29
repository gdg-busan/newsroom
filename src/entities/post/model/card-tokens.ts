/** 인스타그램 카드의 색. 카드에 쓰는 색은 이 파일에만 둔다. */
export const CARD_COLORS = {
  blue: '#4285F4',
  red: '#EA4335',
  yellow: '#FBBC05',
  green: '#34A853',
  ink: '#202124',
  paper: '#F8F9FA',
  white: '#FFFFFF',
} as const;

/** 카드 인덱스에 따라 도는 4색 순서. */
export const BRAND_CYCLE = ['blue', 'red', 'yellow', 'green'] as const;
export type BrandColor = (typeof BRAND_CYCLE)[number];

export const accentOf = (index: number): BrandColor => BRAND_CYCLE[index % BRAND_CYCLE.length];
