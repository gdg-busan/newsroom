// 테스트 전용 가짜 Google API. 네트워크를 쓰지 않고 요청을 기록한다. 서버 모듈 테스트만 쓴다.

export type GoogleCall = {
  method: string;
  /** 쿼리를 뺀 주소. */
  url: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  body: string;
};

/**
 * `METHOD 주소`(쿼리 제외, 예: `POST https://oauth2.googleapis.com/token`)마다 응답을 만든다.
 * 맞는 경로가 없으면 404.
 */
export function fakeGoogleFetch(
  routes: Record<string, (call: GoogleCall) => Response | Promise<Response>>,
) {
  const calls: GoogleCall[] = [];
  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const u = new URL(String(input));
    const call: GoogleCall = {
      method: init?.method ?? 'GET',
      url: `${u.origin}${u.pathname}`,
      query: Object.fromEntries(u.searchParams),
      headers: Object.fromEntries(new Headers(init?.headers)),
      body: init?.body ? String(init.body) : '',
    };
    calls.push(call);
    const route = routes[`${call.method} ${call.url}`];
    return route ? route(call) : Response.json({ error: 'not_found' }, { status: 404 });
  };
  return Object.assign(fn as typeof fetch, { calls });
}
