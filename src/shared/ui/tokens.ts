/** `app/globals.css`의 `@theme` 색 변수(`--color-paper` 등)와 같은 값이다. */
export const TOKENS = {
  paper: '#F6F4EF',
  sheet: '#FFFFFF',
  ink: '#1E1E1E',
  muted: '#5D5950',
  line: '#D8D3C8',
  border: '#8C877C',
  error: '#A4231A',
  focus: '#4285F4',
} as const;

/** `PostStatus`와 같은 7개 값. shared는 entities를 import하지 않으므로 따로 둔다. */
export type StatusTone =
  | 'generating'
  | 'draft'
  | 'needsRecheck'
  | 'approved'
  | 'posted'
  | 'rejected'
  | 'failed';

export type StatusIcon =
  | 'circle-dashed'
  | 'triangle-alert'
  | 'check'
  | 'send'
  | 'x'
  | 'circle-alert'
  | 'loader';

export const STATUS_STYLE: Record<StatusTone, { fg: string; bg: string; icon: StatusIcon }> = {
  draft: { fg: '#4F4B44', bg: '#FFFFFF', icon: 'circle-dashed' },
  needsRecheck: { fg: '#7A4A00', bg: '#FFFFFF', icon: 'triangle-alert' },
  approved: { fg: '#1D6436', bg: '#FFFFFF', icon: 'check' },
  posted: { fg: '#174EA6', bg: '#FFFFFF', icon: 'send' },
  rejected: { fg: '#A4231A', bg: '#FFFFFF', icon: 'x' },
  failed: { fg: '#FFFFFF', bg: '#A4231A', icon: 'circle-alert' },
  generating: { fg: '#3F4A5A', bg: '#FFFFFF', icon: 'loader' },
};
