import type { DocumentReference, Firestore } from 'firebase-admin/firestore';
import {
  type EventStage,
  isStaleGeneration,
  type PostStatus,
  postSchema,
  regenerateBlockedReason,
  STANDALONE_KINDS,
  type StandaloneKind,
  stagePostId,
} from '@/entities/post';
import { githubApiUrl } from '@/shared/config/env.server';
import { nowSeoulIso } from '@/shared/lib/date';

const dispatchUrl = () =>
  `${githubApiUrl()}/repos/gdg-busan/newsroom/actions/workflows/generate.yml/dispatches`;

export class GenerationConflictError extends Error {}
/** `onlyIfMissing`인데 그 단계 글이 이미 있다(반려·실패 포함). */
export class GenerationExistsError extends GenerationConflictError {}
/** 게시했거나 채널에 닿았거나 발행 작업이 잡고 있는 글이라 다시 만들 수 없다. `message`는 화면에 보일 이유다. */
export class GenerationBlockedError extends Error {}

/** 행사가 없거나 `postId`가 그 행사·단계의 글이 아니다. */
export class GenerationTargetError extends Error {}
export class GenerationDispatchError extends Error {}

/** 저장된 글 데이터로 다시 만들 수 있는지 확인한다. 막혔으면 이유를 담아 던진다. */
function assertRegenerable(data: Record<string, unknown>) {
  const publish = (data.publish ?? {}) as Record<string, unknown>;
  const reason = regenerateBlockedReason({
    status: data.status as PostStatus,
    publish: {
      instagram: publish.instagram,
      threads: publish.threads,
      lockedUntil: typeof publish.lockedUntil === 'string' ? publish.lockedUntil : null,
    },
  });
  if (reason) throw new GenerationBlockedError(reason);
}

type Input = {
  eventId: string;
  stage: EventStage;
  /** 카운트다운의 D-값. 카운트다운이면 반드시 넘긴다. */
  day?: number;
  postId?: string;
  operatorMemo?: string;
  instruction?: string;
  /** 새 글의 예약 시각(ISO). 자동 일정이 예정일의 게시 시각으로 채운다. 이미 있는 글은 옮기지 않는다. */
  scheduledAt?: string;
  /** 글이 이미 있으면(반려 포함) 다시 만들지 않고 `GenerationConflictError`. 자동 요청이 쓴다. */
  onlyIfMissing?: boolean;
};
export type StandaloneInput = {
  kind: StandaloneKind;
  memo?: string;
  instruction?: string;
  desiredAt?: string;
  /** 기술 소식의 주제. */
  topic?: string;
};
type Deps = { db: Firestore; token: string; signal?: AbortSignal };

/**
 * 글을 `generating`으로 만들거나 바꾼다. 기존 `content`는 지우지 않는다.
 * 돌려주는 `previous`는 시작하지 못했을 때 되돌릴 상태다(새 글·멈춘 작업이면 `null`).
 */
export async function markGenerating(
  { eventId, stage, day, postId, operatorMemo, instruction, scheduledAt, onlyIfMissing }: Input,
  db: Firestore,
) {
  if ((stage === 'countdown') !== (day !== undefined)) throw new GenerationTargetError();
  // 행사·단계마다 글은 하나다. ID를 고정해 두 운영진이 동시에 눌러도 중복이 생기지 않는다.
  const id = stagePostId(eventId, stage, day);
  if (postId !== undefined && postId !== id) throw new GenerationTargetError();
  const ref = db.doc(`posts/${id}`);
  const startedAt = nowSeoulIso();
  const previous = await db.runTransaction(async (tx): Promise<PostStatus | null> => {
    // 행사 삭제가 이 사이에 끝나면 행사 없는 글이 남으므로 트랜잭션 안에서 확인한다.
    if (!(await tx.get(db.doc(`events/${eventId}`))).exists) throw new GenerationTargetError();
    const snap = await tx.get(ref);
    if (!snap.exists) {
      const { id: _id, ...fields } = postSchema.parse({
        id,
        kind: 'event',
        eventId,
        stage,
        ...(day !== undefined && { countdownDay: day }),
        status: 'generating',
        scheduledAt: scheduledAt ?? null,
        createdAt: startedAt,
        usedFields: [],
        content: null,
        sources: [],
        issues: [],
        publishedUrls: {},
        operatorMemo: operatorMemo ?? '',
        ...(instruction !== undefined && { instruction }),
        error: null,
        generationStartedAt: startedAt,
        updatedAt: startedAt,
      });
      tx.set(ref, fields);
      return null;
    }
    if (onlyIfMissing) throw new GenerationExistsError();
    const data = snap.data() ?? {};
    if (data.kind !== 'event' || data.eventId !== eventId || data.stage !== stage) {
      throw new GenerationTargetError();
    }
    assertRegenerable(data);
    const stale = isStaleGeneration({
      status: data.status,
      generationStartedAt: data.generationStartedAt ?? null,
    });
    if (data.status === 'generating' && !stale) throw new GenerationConflictError();
    tx.update(ref, {
      status: 'generating',
      error: null,
      generationStartedAt: startedAt,
      updatedAt: startedAt,
      ...(operatorMemo !== undefined && { operatorMemo }),
      ...(instruction !== undefined && { instruction }),
    });
    // 멈춘 작업이던 글은 되돌릴 이전 상태가 없으므로 실패로 둔다.
    return stale ? null : (data.status as PostStatus);
  });
  return { id, ref, previous };
}

/**
 * 행사 없는 일반 글을 새 id의 `generating` 문서로 만든다. 기술 소식도 이 문서에 소식 작업 결과를 채운다.
 */
export async function markStandaloneGenerating(
  { kind, memo, instruction, desiredAt, topic }: StandaloneInput,
  db: Firestore,
) {
  const ref = db.collection('posts').doc();
  const startedAt = nowSeoulIso();
  const { id: _id, ...fields } = postSchema.parse({
    id: ref.id,
    kind,
    eventId: null,
    stage: null,
    status: 'generating',
    scheduledAt: null,
    createdAt: startedAt,
    usedFields: [],
    content: null,
    sources: [],
    issues: [],
    publishedUrls: {},
    operatorMemo: '',
    ...(memo !== undefined && { memo }),
    ...(instruction !== undefined && { instruction }),
    ...(desiredAt !== undefined && { desiredAt }),
    ...(topic !== undefined && { topic }),
    error: null,
    generationStartedAt: startedAt,
    updatedAt: startedAt,
  });
  await ref.set(fields);
  return { id: ref.id, ref, previous: null };
}

/**
 * 이미 있는 일반 글을 「처음부터 다시 만들기」로 `generating`으로 되돌린다. 메모·지시·주제·기존 `content`는 그대로 둔다.
 * 행사 글과 같은 규칙: 방금 시작한 작업이 있으면 `GenerationConflictError`, 멈춘 작업이면 되돌릴 상태 없이 실패로 둔다.
 */
export async function markStandaloneRegenerating(postId: string, db: Firestore) {
  const ref = db.doc(`posts/${postId}`);
  const startedAt = nowSeoulIso();
  const previous = await db.runTransaction(async (tx): Promise<PostStatus | null> => {
    const snap = await tx.get(ref);
    const data = snap.exists ? (snap.data() ?? {}) : null;
    if (!data || !(STANDALONE_KINDS as readonly unknown[]).includes(data.kind)) {
      throw new GenerationTargetError();
    }
    assertRegenerable(data);
    const stale = isStaleGeneration({
      status: data.status,
      generationStartedAt: data.generationStartedAt ?? null,
    });
    if (data.status === 'generating' && !stale) throw new GenerationConflictError();
    tx.update(ref, {
      status: 'generating',
      error: null,
      generationStartedAt: startedAt,
      updatedAt: startedAt,
    });
    return stale ? null : (data.status as PostStatus);
  });
  return { id: postId, ref, previous };
}

/** `generate.yml`을 시작한다. 시작하지 못하면 이전 상태(없으면 `failed`)로 되돌리고 `error`를 남긴다. */
async function dispatch(
  { id, ref, previous }: { id: string; ref: DocumentReference; previous: PostStatus | null },
  { token, signal }: Omit<Deps, 'db'>,
): Promise<{ postId: string }> {
  try {
    const res = await fetch(dispatchUrl(), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main', inputs: { postId: id } }),
      signal,
    });
    if (!res.ok) throw new Error(`dispatch ${res.status}`);
  } catch {
    // 복구 쓰기가 실패해도 멈춘 작업 규칙이 풀어 준다.
    await ref
      .update({
        status: previous ?? 'failed',
        error: '초안 작업을 시작하지 못했습니다',
        generationStartedAt: null,
        updatedAt: nowSeoulIso(),
      })
      .catch(() => {});
    throw new GenerationDispatchError();
  }
  return { postId: id };
}

/** 행사 글을 `generating`으로 만들고 GitHub Actions 작업을 시작한다. */
export async function requestGeneration(input: Input, { db, ...deps }: Deps) {
  return dispatch(await markGenerating(input, db), deps);
}

/**
 * 자동 요청(80% 규칙, 매일 일정)용. 글이 없을 때만 만들고, 이미 있거나 만드는 중이면 `exists`.
 * 운영진이 먼저 만들었거나 다른 자동 요청이 이긴 경우라 다시 만들지 않는다.
 */
export async function requestIfMissing(
  input: Omit<Input, 'onlyIfMissing' | 'postId'>,
  deps: Deps,
): Promise<'requested' | 'exists'> {
  try {
    await requestGeneration({ ...input, onlyIfMissing: true }, deps);
    return 'requested';
  } catch (e) {
    if (e instanceof GenerationConflictError) return 'exists';
    throw e;
  }
}

/** 일반 글(`requestStandalonePost`)을 새로 만들고 GitHub Actions 작업을 시작한다. */
export async function requestStandalonePost(input: StandaloneInput, { db, ...deps }: Deps) {
  return dispatch(await markStandaloneGenerating(input, db), deps);
}

/** 일반 글을 같은 문서로 처음부터 다시 만든다. */
export async function regenerateStandalonePost(postId: string, { db, ...deps }: Deps) {
  return dispatch(await markStandaloneRegenerating(postId, db), deps);
}
