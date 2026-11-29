/** 설정 화면에 보이는 Google 연결 상태. 토큰은 담지 않는다. */
export type GoogleConnectionStatus = {
  connected: boolean;
  accountEmail: string | null;
  needsReauth: boolean;
  /** 연결 권한에 시트 읽기가 있고 연결이 살아 있다. */
  canReadSheets: boolean;
};
