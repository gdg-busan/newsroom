/** 설정 화면에 보이는 Google 연결 상태. 토큰은 담지 않는다. */
export type GoogleConnectionStatus = {
  connected: boolean;
  accountEmail: string | null;
  needsReauth: boolean;
};
