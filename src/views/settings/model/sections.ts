// 서버 컴포넌트(`app/(operator)/settings/page.tsx`)도 읽으므로 'use client' 모듈 밖에 둔다.
/** 설정 하위 화면. 주소는 `/settings?section=quality`이고 기본은 `team`이다. */
export const SETTINGS_SECTIONS = [
  ['team', '운영진'],
  ['quality', '글 품질'],
  ['automation', '자동화'],
  ['connections', '연결'],
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number][0];
