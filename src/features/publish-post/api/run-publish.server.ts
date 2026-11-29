import { randomUUID } from 'node:crypto';
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import { confirmedPublicInfo, type Event, eventSchema } from '@/entities/event';
import { type Post, photoRefsOf, postSchema, type SlidePhoto } from '@/entities/post';
import { deletePhotosAdmin } from '@/entities/review-photo/api/photo-repo.server';
import { nowSeoulIso } from '@/shared/lib/date';
import { type ChannelPublish, META_EXPIRED_MESSAGE, type MetaPlatform } from '@/shared/lib/meta';
import {
  PublishAbortError,
  type PublishCall,
  type PublishLog,
} from '@/shared/lib/meta/graph.server';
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
  ownsLock,
  PUBLISH_LOCK_MS,
  planChannels,
} from '../model/publish-plan';

export type PublishRepo = {
  /** 자동 발행으로 승인된 글. 예약 시각은 `duePosts`가 거른다. 형식이 맞지 않는 문서는 `invalid`로 센다. */
  listCandidates(): Promise<{ posts: Post[]; invalid: number }>;
  /** 트랜잭션으로 `at`부터 `PUBLISH_LOCK_MS` 동안 `runId`의 잠금을 잡는다. 잡지 못하면 `null`. */
  claim(postId: string, runId: string, at: Date): Promise<Post | null>;
  /** `ownsLock`이 아니면 `PublishAbortError`. Graph에 쓰기 전에 부른다. */
  assertOwned(postId: string, runId: string, at: Date): Promise<void>;
  /** `ownsLock`일 때만 쓴다(트랜잭션). 아니면 `PublishAbortError`. */
  saveChannel(
    postId: string,
    runId: string,
    channel: MetaPlatform,
    state: ChannelPublish,
    at: Date,
  ): Promise<void>;
  /**
   * 잠금이 아직 `runId`의 것일 때만 다시 읽은 글로 `finishPublish`를 적용하고 잠금을 푼다(트랜잭션).
   * 채널 상태는 쓰지 않는다. 글 상태를 바꾸지 않았으면 `skipped`.
   */
  finish(postId: string, runId: string): Promise<'posted' | 'failed' | 'skipped'>;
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
  /** 지금 시각. 잠금은 글을 잡는 순간부터 센다. */
  clock(): Date;
  /** 게시 완료된 글의 후기 사진을 지운다. Meta는 컨테이너를 만들 때 이미지를 가져가므로 게시 뒤에 지워도 된다. */
  deletePhotos(refs: SlidePhoto[]): Promise<void>;
  newRunId(): string;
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
  stale: false,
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
  runId: string,
  connection: MetaConnection,
  now: Date,
): Promise<void> {
  // 채널 상태는 단계마다 저장하고, 마무리는 저장된 문서로 판단한다.
  const checkpoint = () => deps.repo.assertOwned(post.id, runId, deps.clock());
  for (const channel of planChannels(post)) {
    const prev = post.publish[channel];
    const save = (state: ChannelPublish) =>
      deps.repo.saveChannel(post.id, runId, channel, state, deps.clock());
    const log: PublishLog = (e) => deps.log({ postId: post.id, channel, ...e });
    const account = connection[channel];
    let blocked: string | null = null;
    if (!post.content) blocked = '글 내용이 없습니다.';
    else if (!account || (account.expiresAt && Date.parse(account.expiresAt) <= now.getTime()))
      blocked = META_EXPIRED_MESSAGE;
    else if (channel === 'instagram') blocked = httpsBaseError(deps.appBaseUrl);

    if (blocked || !post.content || !account) {
      await save(failState(prev, blocked ?? '', now));
      deps.log({ postId: post.id, channel, step: 'precheck' });
      continue;
    }
    const { instagram, threads } = post.content;
    if (channel === 'instagram')
      await deps.instagram(account, log).publishCarousel({
        imageUrls: instagram.slides.map((_, i) => deps.cardUrl(post.id, i)),
        alts: instagram.slides.map((s) => s.alt),
        caption: instagram.caption,
        existing: prev,
        onProgress: save,
        checkpoint,
      });
    else
      await deps.threads(account, log).publishText({
        text: threads.text,
        link: await threadsLink(deps, post),
        existing: prev,
        onProgress: save,
        checkpoint,
      });
  }
}

/**
 * 게시 완료된 글의 사진을 지운다. 실패해도 게시 결과는 바꾸지 않고, 남은 사진은 매일 정리 작업이 지운다.
 * 실패했거나 다시 시도하는 글은 카드 경로가 사진을 다시 읽으므로 여기서 지우지 않는다.
 */
async function deletePostedPhotos(deps: PublishDeps, post: Post): Promise<void> {
  const refs = photoRefsOf(post.content);
  if (!refs.length) return;
  try {
    await deps.deletePhotos(refs);
  } catch (e) {
    deps.log({
      postId: post.id,
      step: 'deletePhotos',
      code: e instanceof Error ? e.name : 'unknown',
    });
  }
}

/**
 * 예약 시각이 지난 자동 발행 글을 하나씩 잡아 올린다. 채널별 진행 상태는 단계마다 저장하므로
 * 중간에 멈춰도 다음 실행이 이어 간다. 한 글이 실패해도 나머지 글은 계속한다.
 */
export async function runPublish(
  deps: PublishDeps,
  now: Date,
): Promise<{ published: number; failed: number }> {
  const { posts, invalid } = await deps.repo.listCandidates();
  let published = 0;
  let failed = invalid;
  const due = duePosts(posts, now);
  if (due.length === 0) return { published, failed };
  const connection = await deps.repo.loadConnection();
  const runId = deps.newRunId();
  for (const { id } of due) {
    try {
      const post = await deps.repo.claim(id, runId, deps.clock());
      if (!post) continue;
      await publishPost(deps, post, runId, connection, now);
      const outcome = await deps.repo.finish(id, runId);
      if (outcome === 'posted') {
        published += 1;
        await deletePostedPhotos(deps, post);
      }
      if (outcome === 'failed') failed += 1;
    } catch (e) {
      if (e instanceof PublishAbortError) {
        // 잠금을 잃었거나 운영진이 발행 방식·상태를 바꿨다. 이 글에는 더 쓰지 않는다.
        deps.log({ postId: id, step: 'aborted' });
        continue;
      }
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
  const read = async (tx: Transaction, id: string) => {
    const snap = await tx.get(ref(id));
    return snap.exists ? parsePost(id, snap.data()) : null;
  };
  const owned = async (tx: Transaction, id: string, runId: string, at: Date) => {
    const post = await read(tx, id);
    if (!post || !ownsLock(post, runId, at)) throw new PublishAbortError();
  };
  return {
    listCandidates: async () => {
      const snap = await db
        .collection('posts')
        .where('status', '==', 'approved')
        .where('publishMode', '==', 'auto')
        .get();
      let invalid = 0;
      const posts = snap.docs.flatMap((d) => {
        const parsed = postSchema.safeParse({ ...d.data(), id: d.id });
        if (parsed.success) return [parsed.data];
        invalid += 1;
        console.error(`글 문서 형식 오류, 건너뜁니다: ${d.id}`);
        return [];
      });
      return { posts, invalid };
    },
    claim: (id, runId, at) =>
      db.runTransaction(async (tx) => {
        const post = await read(tx, id);
        if (!post || !claimable(post, at)) return null;
        const lock = {
          lockedUntil: new Date(at.getTime() + PUBLISH_LOCK_MS).toISOString(),
          lockedBy: runId,
        };
        tx.update(ref(id), {
          'publish.lockedUntil': lock.lockedUntil,
          'publish.lockedBy': lock.lockedBy,
          updatedAt: nowSeoulIso(),
        });
        return { ...post, publish: { ...post.publish, ...lock } };
      }),
    assertOwned: (id, runId, at) => db.runTransaction((tx) => owned(tx, id, runId, at)),
    saveChannel: (id, runId, channel, state, at) =>
      db.runTransaction(async (tx) => {
        await owned(tx, id, runId, at);
        tx.update(ref(id), { [`publish.${channel}`]: state, updatedAt: nowSeoulIso() });
      }),
    finish: (id, runId) =>
      db.runTransaction(async (tx) => {
        const fresh = await read(tx, id);
        // 잠금이 만료됐어도 다른 실행이 잡지 않았으면 마무리한다.
        if (!fresh || fresh.publish.lockedBy !== runId) return 'skipped';
        const patch = finishPublish(fresh);
        tx.update(ref(id), {
          ...patch,
          'publish.lockedUntil': null,
          'publish.lockedBy': null,
          updatedAt: nowSeoulIso(),
        });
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
    clock: () => new Date(),
    newRunId: randomUUID,
    log: (e) => console.error('publish', e),
    deletePhotos: (refs) => deletePhotosAdmin(db, refs),
  };
}
