// 테스트 전용 가짜 Graph API. 네트워크를 쓰지 않고 요청을 기록한다. 서버 모듈 테스트만 쓴다.

export type GraphCall = {
  method: string;
  host: string;
  path: string;
  query: Record<string, string>;
  body: Record<string, string> | undefined;
};

type Options = {
  /** 새로 만든 컨테이너의 상태 조회에 차례로 돌려줄 값. 다 쓰면 마지막 값을 되풀이한다. */
  statusCodes?: string[];
  /** 저장된 컨테이너(`c9`)의 상태. */
  existingStatus?: string;
  quotaUsage?: number;
  /** `METHOD 경로`가 맞으면 이 오류로 응답한다. 예: `POST /v1.0/th1/threads_publish` */
  failOn?: Record<string, { status: number; code: number; subcode?: number }>;
  permalink?: string;
};

export function fakeGraph(o: Options = {}) {
  const calls: GraphCall[] = [];
  const statuses = [...(o.statusCodes ?? ['FINISHED'])];
  let seq = 0;

  const fn = async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body
      ? Object.fromEntries(new URLSearchParams(String(init.body)))
      : undefined;
    const path = url.pathname;
    calls.push({ method, host: url.host, path, query: Object.fromEntries(url.searchParams), body });
    const fail = o.failOn?.[`${method} ${path}`];
    if (fail)
      return Response.json(
        { error: { message: '실패', code: fail.code, error_subcode: fail.subcode } },
        { status: fail.status },
      );

    const json = (v: unknown) => Response.json(v);
    const last = path.split('/').at(-1) ?? '';
    if (method === 'POST') {
      if (last === 'media_publish' || last === 'threads_publish') return json({ id: 'm1' });
      seq += 1;
      return json({ id: body?.media_type === 'CAROUSEL' ? 'carousel' : `c${seq}` });
    }
    if (last === 'content_publishing_limit')
      return json({ data: [{ quota_usage: o.quotaUsage ?? 0, config: { quota_total: 50 } }] });
    const fields = url.searchParams.get('fields') ?? '';
    if (fields.startsWith('status')) {
      const value =
        last === 'c9' && o.existingStatus
          ? o.existingStatus
          : statuses.length > 1
            ? statuses.shift()
            : statuses[0];
      return json(fields === 'status_code' ? { status_code: value } : { status: value });
    }
    if (fields === 'permalink')
      return json({
        permalink:
          o.permalink ??
          (url.host.includes('threads')
            ? 'https://www.threads.com/@gdgbusan/post/abc'
            : 'https://www.instagram.com/p/abc/'),
      });
    return json({});
  };
  return Object.assign(fn as typeof fetch, { calls });
}
