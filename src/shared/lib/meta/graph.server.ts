import {
  type ChannelPublish,
  META_ALREADY_PUBLISHED_MESSAGE,
  META_EXPIRED_MESSAGE,
  META_STALE_PUBLISHED_MESSAGE,
  type MetaPlatform,
} from './model';

/**
 * Graph API 주소·버전·필드. 2026-11-28 공식 문서 기준.
 * - Instagram(통합 로그인, 2026-11-28 실제 토큰으로 확인): https://developers.facebook.com/docs/instagram-platform/content-publishing
 * - Threads: https://developers.facebook.com/docs/threads/posts
 * 실제 응답과 다르면 여기만 고친다.
 */
export const GRAPH = {
  instagram: {
    // 통합 로그인 토큰(`EAA…`)은 graph.facebook.com에서만 통하고 만료·갱신이 없다.
    api: 'https://graph.facebook.com/v27.0',
  },
  threads: {
    root: 'https://graph.threads.com',
    api: 'https://graph.threads.com/v1.0',
    refreshGrant: 'th_refresh_token',
  },
} as const;

/** 응답 없는 호출 하나가 게시 작업 전체를 멈추지 않게 한다. 시간이 지나면 일반 연결 실패로 처리된다. */
const REQUEST_TIMEOUT_MS = 30_000;

/** 컨테이너 상태는 1분에 한 번, 다섯 번까지 본다(문서 권고). */
export const STATUS_POLL_MS = 60_000;
export const STATUS_POLL_MAX = 5;

export class MetaGraphError extends Error {
  constructor(
    readonly status: number,
    readonly code: number | null,
    readonly subcode: number | null,
  ) {
    super(`meta graph ${status}`);
    this.name = 'MetaGraphError';
  }
}

/** 잠금을 잃었거나 글이 더는 자동 발행 대상이 아니다. 실패로 저장하지 않고 이 글의 처리를 멈춘다. */
export class PublishAbortError extends Error {
  constructor() {
    super('publish aborted');
    this.name = 'PublishAbortError';
  }
}

/** 우리가 정한 실패 사유. 문구를 그대로 운영진에게 보여 준다. */
export class PublishStepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PublishStepError';
  }
}

type Json = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** 토큰은 `access_token` 인자로 보낸다. 오류 응답은 코드만 남기고 본문은 버린다. */
export async function graphRequest(
  fetch: typeof globalThis.fetch,
  method: 'GET' | 'POST',
  url: string,
  params: Record<string, string>,
): Promise<Json> {
  const body = new URLSearchParams(params);
  const signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const res =
    method === 'GET'
      ? await fetch(`${url}?${body}`, { signal })
      : await fetch(url, { method, body, signal });
  const json = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const error = (json.error ?? {}) as Json;
    throw new MetaGraphError(res.status, num(error.code), num(error.error_subcode));
  }
  return json;
}

export function graphApi(platform: MetaPlatform, token: string, fetch: typeof globalThis.fetch) {
  const call = (method: 'GET' | 'POST', path: string, params: Record<string, string>) =>
    graphRequest(fetch, method, `${GRAPH[platform].api}${path}`, {
      ...params,
      access_token: token,
    });
  return {
    get: (path: string, params: Record<string, string> = {}) => call('GET', path, params),
    post: (path: string, params: Record<string, string>) => call('POST', path, params),
  };
}

export function stringField(json: Json, key: string): string {
  const v = json[key];
  if (typeof v === 'string' && v) return v;
  if (typeof v === 'number') return String(v);
  throw new PublishStepError('Meta 응답 형식이 예상과 다릅니다. 잠시 후 다시 시도하세요.');
}

export type PublishLog = (entry: {
  step: string;
  status: number | null;
  code: number | null;
  subcode: number | null;
}) => void;

/** 토큰·캡션·응답 본문은 남기지 않는다. */
export const defaultPublishLog: PublishLog = (entry) => console.error('meta publish', entry);
export const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export type ClientDeps = {
  userId: string;
  token: string;
  fetch: typeof globalThis.fetch;
  sleep?: (ms: number) => Promise<void>;
  log?: PublishLog;
};

export type PublishCall = {
  existing: ChannelPublish | null;
  /** 단계가 끝날 때마다 부른다. 저장이 끝나야 다음 단계로 간다. */
  onProgress?: (state: ChannelPublish) => Promise<void> | void;
  /** 컨테이너 생성과 게시 직전에 부른다. `PublishAbortError`를 던지면 Graph에 쓰지 않고 멈춘다. */
  checkpoint?: () => Promise<void>;
};

type Flow = PublishCall & {
  sleep: (ms: number) => Promise<void>;
  log: PublishLog;
  /** 컨테이너를 만든 뒤 첫 상태 조회까지 기다리는 시간. */
  waitAfterCreateMs: number;
  status(containerId: string): Promise<string>;
  create(): Promise<string>;
  beforePublish?(): Promise<void>;
  publish(containerId: string): Promise<string>;
  permalink(mediaId: string): Promise<string>;
  /** 플랫폼 고유 오류 코드의 사유. 모르면 `null`. */
  describe?(e: MetaGraphError): string | null;
};

const ALREADY_PUBLISHED = META_ALREADY_PUBLISHED_MESSAGE;

function reason(e: unknown, describe?: (e: MetaGraphError) => string | null): string {
  if (e instanceof PublishStepError) return e.message;
  if (e instanceof MetaGraphError) {
    if (e.code === 190) return META_EXPIRED_MESSAGE;
    return (
      describe?.(e) ??
      `게시하지 못했습니다(오류 ${e.code ?? e.status}${e.subcode ? `/${e.subcode}` : ''}). 다시 시도하세요.`
    );
  }
  return 'Meta에 연결하지 못했습니다. 잠시 후 다시 시도하세요.';
}

async function waitFinished(f: Flow, containerId: string) {
  for (let i = 0; i < STATUS_POLL_MAX; i++) {
    const code = await f.status(containerId);
    if (code === 'FINISHED') return;
    if (code === 'PUBLISHED') throw new PublishStepError(ALREADY_PUBLISHED);
    if (code === 'ERROR' || code === 'EXPIRED')
      throw new PublishStepError('게시물을 준비하지 못했습니다. 다시 시도하면 새로 만듭니다.');
    if (i < STATUS_POLL_MAX - 1) await f.sleep(STATUS_POLL_MS);
  }
  throw new PublishStepError('아직 게시물을 준비하는 중입니다. 잠시 후 다시 시도하세요.');
}

/**
 * 컨테이너 생성 → 준비 확인 → 게시 → 주소 조회. 저장된 상태(`existing`)가 있으면 그 단계부터 잇는다.
 * 미디어 id가 있으면 주소만, 컨테이너가 `PUBLISHED`면 다시 올리지 않고 실패로 알리고,
 * `FINISHED`면 게시만, `EXPIRED`·`ERROR`면 새로 만든다. 실패해도 던지지 않고 `failed` 상태를 돌려준다.
 * `stale`(고치기 전 내용) 채널은 미디어 id가 있거나 컨테이너가 `PUBLISHED`면 올리지 않고 사람이 확인하게 하고,
 * 그 밖의 컨테이너는 예전 내용이므로 버리고 지금 내용으로 새로 만든다.
 */
export async function runContainerFlow(f: Flow): Promise<ChannelPublish> {
  let state: ChannelPublish = {
    state: 'pending',
    containerId: null,
    mediaId: null,
    permalink: null,
    stale: false,
    ...f.existing,
    error: null,
    attemptedAt: new Date().toISOString(),
  };
  const save = async (patch: Partial<ChannelPublish>) => {
    state = { ...state, ...patch };
    await f.onProgress?.(state);
    return state;
  };
  if (state.state === 'published') return state;
  let step = 'status';
  try {
    if (state.stale) {
      if (state.mediaId) throw new PublishStepError(META_STALE_PUBLISHED_MESSAGE);
      if (state.containerId && (await f.status(state.containerId)) === 'PUBLISHED')
        throw new PublishStepError(META_STALE_PUBLISHED_MESSAGE);
      state = { ...state, containerId: null, mediaId: null, stale: false };
    }
    if (!state.mediaId) {
      let ready = false;
      if (state.containerId) {
        const code = await f.status(state.containerId);
        if (code === 'PUBLISHED') throw new PublishStepError(ALREADY_PUBLISHED);
        ready = code === 'FINISHED';
        if (code === 'EXPIRED' || code === 'ERROR') state = { ...state, containerId: null };
      }
      if (!state.containerId) {
        step = 'create';
        await f.checkpoint?.();
        await save({ state: 'container', containerId: await f.create() });
        if (f.waitAfterCreateMs) await f.sleep(f.waitAfterCreateMs);
      }
      const containerId = state.containerId as string;
      step = 'status';
      if (!ready) await waitFinished(f, containerId);
      step = 'limit';
      await f.beforePublish?.();
      step = 'publish';
      await f.checkpoint?.();
      await save({ mediaId: await f.publish(containerId) });
    }
    step = 'permalink';
    return await save({
      state: 'published',
      permalink: await f.permalink(state.mediaId as string),
    });
  } catch (e) {
    if (e instanceof PublishAbortError) throw e;
    f.log({
      step,
      status: e instanceof MetaGraphError ? e.status : null,
      code: e instanceof MetaGraphError ? e.code : null,
      subcode: e instanceof MetaGraphError ? e.subcode : null,
    });
    return save({ state: 'failed', error: reason(e, f.describe) });
  }
}
