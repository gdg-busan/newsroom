import type { Firestore } from 'firebase-admin/firestore';
import { confirmedPublicInfo, type Event, eventSchema } from '@/entities/event';
import { type Post, postSchema } from '@/entities/post';
import { nowSeoulIso } from '@/shared/lib/date';
import { type ChannelPublish, META_EXPIRED_MESSAGE, type MetaPlatform } from '@/shared/lib/meta';
import type { PublishCall, PublishLog } from '@/shared/lib/meta/graph.server';
import { createInstagramClient } from '@/shared/lib/meta/instagram.server';
import { createThreadsClient } from '@/shared/lib/meta/threads.server';
import {
  type MetaAccount,
  type MetaConnection,
  readMetaConnection,
} from '@/shared/lib/meta/tokens.server';
import {
  claimable,
  duePosts,
  finishPublish,
  PUBLISH_LOCK_MS,
  planChannels,
} from '../model/publish-plan';

export type PublishRepo = {
  /** 자동 발행으로 승인된 글. 예약 시각은 `duePosts`가 거른다. */
  listCandidates(): Promise<Post[]>;
  /** 트랜잭션으로 잠금을 잡는다. 이미 잡혔거나 대상이 아니면 `null`. */
  claim(postId: string, now: Date): Promise<Post | null>;
  saveChannel(postId: string, channel: MetaPlatform, state: ChannelPublish): Promise<void>;
  /** `finishPublish` 결과를 트랜잭션으로 쓴다. */
  finish(postId: string, result: Post['publish']): Promise<'posted' | 'failed' | 'skipped'>;
  loadEvent(eventId: string): Promise<Event | null>;
  loadConnection(): Promise<MetaConnection>;
};

type Clients = {
  instagram(
    account: MetaAccount,
    log: PublishLog,
  ): {
    publishCarousel(
      input: PublishCall & { imageUrls: string[]; alts: string[]; caption: string },
    ): Promise<ChannelPublish>;
  };
  threads(
    account: MetaAccount,
    log: PublishLog,
  ): {
    publishText(
      input: PublishCall & { text: string; link: string | null },
    ): Promise<ChannelPublish>;
  };
};

export type PublishDeps = Clients & {
  repo: PublishRepo;
  cardUrl(postId: string, slide: number): string;
  appBaseUrl(): string;
  /** 글 id·채널·단계·오류 코드만 받는다. */
  log(entry: {
    postId: string;
    channel?: MetaPlatform;
    step: string;
    status?: number | null;
    code?: number | string | null;
    subcode?: number | null;
  }): void;
};

const failState = (prev: ChannelPublish | null, error: string, now: Date): ChannelPublish => ({
  state: 'failed',
  containerId: null,
  mediaId: null,
  permalink: null,
  ...prev,
  error,
  attemptedAt: now.toISOString(),
});

function httpsBaseError(appBaseUrl: () => string): string | null {
  let base: string;
  try {
    base = appBaseUrl();
  } catch {
    return 'APP_BASE_URL이 설정되지 않아 인스타그램이 카드 이미지를 가져갈 수 없습니다.';
  }
  return base.startsWith('https://')
    ? null
    : 'APP_BASE_URL이 https 주소가 아니라 인스타그램이 카드 이미지를 가져갈 수 없습니다.';
}

async function threadsLink(deps: PublishDeps, post: Post): Promise<string | null> {
  if (post.kind === 'news') return post.sources[0] ?? null;
  if (!post.eventId) return null;
  // 승인 뒤 신청 링크가 바뀌었을 수 있어 게시할 때 다시 읽는다.
  const event = await deps.repo.loadEvent(post.eventId);
  return (event && confirmedPublicInfo(event).signupUrl) || null;
}

async function publishPost(
  deps: PublishDeps,
  post: Post,
  connection: MetaConnection,
  now: Date,
): Promise<Post['publish']> {
  const result = { ...post.publish };
  for (const channel of planChannels(post)) {
    const prev = post.publish[channel];
    const save = (state: ChannelPublish) => deps.repo.saveChannel(post.id, channel, state);
    const log: PublishLog = (e) => deps.log({ postId: post.id, channel, ...e });
    const account = connection[channel];
    let blocked: string | null = null;
    if (!post.content) blocked = '글 내용이 없습니다.';
    else if (!account || Date.parse(account.expiresAt) <= now.getTime())
      blocked = META_EXPIRED_MESSAGE;
    else if (channel === 'instagram') blocked = httpsBaseError(deps.appBaseUrl);

    if (blocked || !post.content || !account) {
      result[channel] = failState(prev, blocked ?? '', now);
      await save(result[channel]);
      deps.log({ postId: post.id, channel, step: 'precheck' });
      continue;
    }
    const { instagram, threads } = post.content;
    result[channel] =
      channel === 'instagram'
        ? await deps.instagram(account, log).publishCarousel({
            imageUrls: instagram.slides.map((_, i) => deps.cardUrl(post.id, i)),
            alts: instagram.slides.map((s) => s.alt),
            caption: instagram.caption,
            existing: prev,
            onProgress: save,
          })
        : await deps.threads(account, log).publishText({
            text: threads.text,
            link: await threadsLink(deps, post),
            existing: prev,
            onProgress: save,
          });
  }
  return result;
}

/**
 * 예약 시각이 지난 자동 발행 글을 하나씩 잡아 올린다. 채널별 진행 상태는 단계마다 저장하므로
 * 중간에 멈춰도 다음 실행이 이어 간다. 한 글이 실패해도 나머지 글은 계속한다.
 */
export async function runPublish(
  deps: PublishDeps,
  now: Date,
): Promise<{ published: number; failed: number }> {
  let published = 0;
  let failed = 0;
  const due = duePosts(await deps.repo.listCandidates(), now);
  if (due.length === 0) return { published, failed };
  const connection = await deps.repo.loadConnection();
  for (const { id } of due) {
    try {
      const post = await deps.repo.claim(id, now);
      if (!post) continue;
      const outcome = await deps.repo.finish(id, await publishPost(deps, post, connection, now));
      if (outcome === 'posted') published += 1;
      if (outcome === 'failed') failed += 1;
    } catch (e) {
      // 잠금은 그대로 두면 만료 뒤 다음 실행이 저장된 상태부터 잇는다.
      deps.log({ postId: id, step: 'run', code: e instanceof Error ? e.name : 'unknown' });
      failed += 1;
    }
  }
  return { published, failed };
}

const parsePost = (id: string, data: unknown) => postSchema.parse({ ...(data as object), id });

/** Firestore(Admin SDK) 저장소. 쓸 때마다 `updatedAt`을 바꿔 열어 둔 화면의 덮어쓰기를 막는다. */
export function firestorePublishRepo(db: Firestore): PublishRepo {
  const ref = (id: string) => db.doc(`posts/${id}`);
  return {
    listCandidates: async () => {
      const snap = await db
        .collection('posts')
        .where('status', '==', 'approved')
        .where('publishMode', '==', 'auto')
        .get();
      return snap.docs.map((d) => parsePost(d.id, d.data()));
    },
    claim: (id, now) =>
      db.runTransaction(async (tx) => {
        const snap = await tx.get(ref(id));
        if (!snap.exists) return null;
        const post = parsePost(id, snap.data());
        if (!claimable(post, now)) return null;
        const lockedUntil = new Date(now.getTime() + PUBLISH_LOCK_MS).toISOString();
        tx.update(ref(id), { 'publish.lockedUntil': lockedUntil, updatedAt: nowSeoulIso() });
        return { ...post, publish: { ...post.publish, lockedUntil } };
      }),
    saveChannel: async (id, channel, state) => {
      await ref(id).update({ [`publish.${channel}`]: state, updatedAt: nowSeoulIso() });
    },
    finish: (id, result) =>
      db.runTransaction(async (tx) => {
        const snap = await tx.get(ref(id));
        if (!snap.exists) return 'skipped';
        const patch = finishPublish(parsePost(id, snap.data()), result);
        tx.update(ref(id), { ...patch, updatedAt: nowSeoulIso() });
        return patch.status === 'posted' || patch.status === 'failed' ? patch.status : 'skipped';
      }),
    loadEvent: async (id) => {
      const snap = await db.doc(`events/${id}`).get();
      return snap.exists ? eventSchema.parse({ ...snap.data(), id }) : null;
    },
    loadConnection: () => readMetaConnection(db),
  };
}

/** 게시 작업 스크립트가 쓰는 실제 의존성. */
export function defaultPublishDeps(
  db: Firestore,
  env: { cardUrl: PublishDeps['cardUrl']; appBaseUrl: PublishDeps['appBaseUrl'] },
): PublishDeps {
  return {
    repo: firestorePublishRepo(db),
    instagram: (a, log) => createInstagramClient({ userId: a.userId, token: a.token, fetch, log }),
    threads: (a, log) => createThreadsClient({ userId: a.userId, token: a.token, fetch, log }),
    ...env,
    log: (e) => console.error('publish', e),
  };
}
