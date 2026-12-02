import type { Firestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { eventSchema } from '@/entities/event';
import {
  captionMaxEmoji,
  isMemoKind,
  POST_KIND_LABELS,
  type Post,
  type PostContent,
  photoRefsOf,
  postSchema,
  type SlidePhoto,
  stageLabel,
} from '@/entities/post';
import {
  groupPhotoCards,
  MAX_PHOTO_CARDS,
  MAX_SELECTED_PHOTOS,
  selectedPhotos,
} from '@/entities/review-photo';
import {
  deletePhotosAdmin,
  listEventPhotos,
  markPhotosUsed,
  readPhotoJpeg,
} from '@/entities/review-photo/api/photo-repo.server';
import {
  BudgetExceededError,
  type ClaudeCaller,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { nowSeoulIso } from '@/shared/lib/date';
import { buildEventMaterial } from '../model/material';
import { loadGenerationContext } from './load-context.server';
import { type GenerateInput, generatePost } from './pipeline.server';

/** 소식 작업의 결과. `collect-news`의 `runWeeklyNews`가 돌려주는 값 중 「새 글」 요청에서 나오는 것. */
type NewsResult = 'created' | 'skipped-budget' | 'skipped-no-topic';
type Deps = {
  db: Firestore;
  caller: ClaudeCaller;
  /** 기술 소식 글을 그 글 문서에 채운다. 기능끼리 import하지 않도록 `scripts/`가 넣어 준다. */
  runNews?: (post: Post) => Promise<NewsResult>;
};

const REASONS = {
  budget: '이번 달 Claude 사용 한도에 도달했습니다',
  refusal: 'Claude가 이 글을 만들지 않았습니다. 재료를 확인한 뒤 다시 시도해 주세요',
  format: 'Claude 응답 형식이 맞지 않았습니다. 다시 시도해 주세요',
  unknown: '초안을 만들지 못했습니다. 다시 시도해 주세요',
  noTopic: '소개할 만한 기술 소식을 찾지 못했습니다',
  noTopicMatch:
    '적은 주제로 원문을 찾지 못했습니다. 주제를 바꾸거나 주제 칸에 원문 링크를 함께 적어 주세요',
};

/** 소식 작업이 글을 채우지 못한 이유. 오류가 아니라 결과로 오므로 따로 옮긴다. */
class NewsSkippedError extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

function reasonOf(e: unknown): string | null {
  if (e instanceof NewsSkippedError) return e.reason;
  if (e instanceof BudgetExceededError) return REASONS.budget;
  if (e instanceof ClaudeRefusalError) return REASONS.refusal;
  if (e instanceof ClaudeFormatError || e instanceof ClaudeContinuationLimitError) {
    return REASONS.format;
  }
  return null;
}

/** Claude에 넘기는 사진 폭. 원본(1080px)을 줄여 토큰을 아낀다. */
const PHOTO_PROMPT_WIDTH = 540;

type ReviewPhotos = {
  photos: GenerateInput['photos'];
  photoCards?: number[];
  unused: SlidePhoto[];
};

/**
 * 후기 글에 쓸 사진을 고른 순서대로 준비하고 고른 사진에 이 글을 적는다. 어느 글에도 쓰이지 않거나
 * 이 글에서 뺀 사진은 `unused`로 돌려주고, 초안을 저장한 뒤에 지운다(명세 §5 「지우기」). 생성이 실패하면
 * 예전 글이 그 사진을 계속 가리키므로 먼저 지우지 않는다. 고른 사진이 없으면 아무것도 지우지 않는다.
 * 고른 사진을 행사의 묶음(`photoCardSizes`)대로 카드로 나누고, 원본이 있는 사진만 남긴 앞의 8장 카드에 든 사진만 쓴다.
 * 표지·마무리를 더해 10장이다. 미확인: Instagram 캐러셀 최대 10장(문서 기준)
 */
async function prepareReviewPhotos(
  db: Firestore,
  postId: string,
  eventId: string,
  photoCardSizes: number[],
): Promise<ReviewPhotos> {
  const none: ReviewPhotos = { photos: undefined, unused: [] };
  const all = await listEventPhotos(db, eventId);
  // 화면이 20장까지만 고르게 하지만 서버에서도 고른 순서대로 앞의 20장만 읽는다.
  const selected = selectedPhotos(all).slice(0, MAX_SELECTED_PHOTOS);
  if (!selected.length) return none;
  const ref = (photoId: string) => ({ eventId, photoId });
  // 정한 묶음대로 먼저 나눈 뒤 카드마다 원본이 없는 사진만 뺀다. 먼저 거르면 뒤 카드의 사진이 앞으로 밀린다.
  // 원본이 없는 사진은 이 글에 쓴다고 적지 않는다.
  type Read = NonNullable<GenerateInput['photos']>[number];
  const cards: Read[][] = [];
  // 화면이 카드 8장을 넘지 않게 막지만 서버에서도 앞의 8장 카드만 쓴다. 8장을 채우면 뒤 사진은 읽지 않고
  // 이 글에 쓴다고 적지 않는다.
  for (const card of groupPhotoCards(selected, photoCardSizes)) {
    if (cards.length >= MAX_PHOTO_CARDS) break;
    const read: Read[] = [];
    for (const p of card) {
      const jpeg = await readPhotoJpeg(db, ref(p.id));
      if (!jpeg) {
        console.error('사진 원본이 없어 건너뜁니다', p.id);
        continue;
      }
      const small = await sharp(jpeg).resize({ width: PHOTO_PROMPT_WIDTH }).jpeg().toBuffer();
      read.push({ ref: ref(p.id), jpegBase64: small.toString('base64') });
    }
    if (read.length) cards.push(read);
  }
  const photos = cards.flat();
  if (!photos.length) return none;
  await markPhotosUsed(
    db,
    photos.map((p) => p.ref),
    postId,
  );
  const unused = all
    .filter((p) => p.selectedOrder === null && (!p.usedByPostId || p.usedByPostId === postId))
    .map((p) => ref(p.id));
  return { photos, photoCards: cards.map((c) => c.length), unused };
}

/**
 * 저장한 초안이 쓰지 않는 사진을 지운다. 생성하는 동안 운영진이 다시 고른 사진은 남기도록 지우기 직전에
 * 사진 목록을 다시 읽어, 그때도 고르지 않았고 다른 글이 쓰지 않는 사진만 지운다.
 * 초안은 이미 저장됐으므로 실패해도 글을 `failed`로 바꾸지 않고 글 id·오류 이름만 남긴다.
 * 남은 사진은 매일 정리 작업이 지운다.
 */
async function deleteUnusedPhotos(
  db: Firestore,
  postId: string,
  unused: SlidePhoto[],
  content: PostContent,
): Promise<void> {
  const kept = new Set(photoRefsOf(content).map((r) => `${r.eventId}/${r.photoId}`));
  try {
    const eventIds = [...new Set(unused.map((r) => r.eventId))];
    const stillUnused = new Set(
      (
        await Promise.all(eventIds.map((id) => listEventPhotos(db, id).then((ps) => ({ id, ps }))))
      ).flatMap(({ id, ps }) =>
        ps
          .filter((p) => p.selectedOrder === null && (!p.usedByPostId || p.usedByPostId === postId))
          .map((p) => `${id}/${p.id}`),
      ),
    );
    // ponytail: 다시 읽은 뒤 지우기 전 사이(수 ms)에 고른 사진은 지울 수 있다. 문제가 되면 사진마다 트랜잭션으로 확인한다.
    const refs = unused.filter(
      (r) => !kept.has(`${r.eventId}/${r.photoId}`) && stillUnused.has(`${r.eventId}/${r.photoId}`),
    );
    await deletePhotosAdmin(db, refs);
  } catch (e) {
    console.error('쓰지 않는 사진을 지우지 못했습니다', postId, (e as Error).name);
  }
}

/**
 * 글 한 건을 만든다. 행사 글의 재료는 실행 시점의 행사 문서에서 다시 계산하고, 메모 글은 글의 메모를,
 * 기술 소식은 소식 작업(`runNews`)을 쓴다.
 * Claude 쪽 실패는 글을 `failed`로 기록하고 끝낸다. 그 밖의 오류는 기록한 뒤 다시 던진다.
 * 글 내용·재료는 로그에 남기지 않는다.
 */
export async function runGeneration(postId: string, { db, caller, runNews }: Deps): Promise<void> {
  const postRef = db.doc(`posts/${postId}`);
  const snap = await postRef.get();
  if (!snap.exists) throw new Error('글을 찾을 수 없습니다');
  /** 글이 그사이 지워졌으면(행사 삭제) `true`. Firestore `NOT_FOUND`는 코드 5다. */
  const fail = async (error: string): Promise<boolean> => {
    try {
      await postRef.update({
        status: 'failed',
        error,
        generationStartedAt: null,
        updatedAt: nowSeoulIso(),
      });
      return false;
    } catch (e) {
      if ((e as { code?: unknown }).code === 5) return true;
      throw e;
    }
  };

  /** 쓸 수 없는 틀을 본문 틀로 바꾼 카드. 승인을 막지 않으므로 issues 대신 로그로만 남긴다. */
  const logLayoutFixes = (id: string, fixes: number[] = []) => {
    for (const i of fixes) console.info(`카드 틀을 본문으로 바꿨습니다: ${id} 카드 ${i + 1}`);
  };

  const saveDraft = (fields: Pick<Post, 'content' | 'issues' | 'usedFields' | 'checkContext'>) =>
    postRef.update({
      ...fields,
      // 새로 만든 글은 내용을 통째로 바꾼다. 되돌리면 지운 사진을 가리키는 예전 글이 돌아오므로 비운다.
      previousContent: null,
      status: 'draft',
      updatedAt: nowSeoulIso(),
      error: null,
      generationStartedAt: null,
    });

  try {
    const post = postSchema.parse({ ...snap.data(), id: postId });
    if (post.kind === 'news') {
      if (!runNews) throw new Error('소식 작업이 없습니다');
      const result = await runNews(post);
      if (result === 'skipped-budget') throw new NewsSkippedError(REASONS.budget);
      if (result === 'skipped-no-topic')
        throw new NewsSkippedError(post.topic ? REASONS.noTopicMatch : REASONS.noTopic);
      return;
    }
    if (isMemoKind(post.kind)) {
      const memo = post.memo ?? '';
      const { styleSamples, bannedPhrases } = await loadGenerationContext(db);
      const maxEmoji = captionMaxEmoji(styleSamples);
      const { content, issues, layoutFixes } = await generatePost(caller, {
        kind: post.kind,
        stageOrTopic: POST_KIND_LABELS[post.kind],
        material: memo,
        memo,
        instruction: post.instruction,
        info: {},
        sources: [],
        operatorMemo: post.operatorMemo,
        styleSamples,
        bannedPhrases,
        maxEmoji,
      });
      logLayoutFixes(postId, layoutFixes);
      await saveDraft({
        content,
        issues,
        usedFields: [],
        checkContext: { info: {}, sources: [], material: memo, memo, maxEmoji },
      });
      return;
    }
    if (!post.eventId || !post.stage) throw new Error('행사 글이 아닙니다');
    const [eventSnap, { styleSamples, bannedPhrases }] = await Promise.all([
      db.doc(`events/${post.eventId}`).get(),
      loadGenerationContext(db),
    ]);
    if (!eventSnap.exists) throw new Error('행사를 찾을 수 없습니다');
    const event = eventSchema.parse({ ...eventSnap.data(), id: eventSnap.id });
    const { material, info, usedFields, allowedUrls } = buildEventMaterial(
      event,
      post.stage,
      post.countdownDay,
    );
    const { photos, photoCards, unused }: ReviewPhotos =
      post.stage === 'review'
        ? await prepareReviewPhotos(db, postId, post.eventId, event.review.photoCardSizes)
        : { photos: undefined, unused: [] };
    const maxEmoji = captionMaxEmoji(styleSamples);
    const { content, issues, layoutFixes } = await generatePost(caller, {
      kind: 'event',
      stage: post.stage,
      stageOrTopic: stageLabel(post.stage, post.countdownDay),
      material,
      info,
      sources: post.sources,
      operatorMemo: post.operatorMemo,
      instruction: post.instruction,
      styleSamples,
      bannedPhrases,
      allowedUrls,
      maxEmoji,
      ...(photos && { photos, photoCards }),
    });
    logLayoutFixes(postId, layoutFixes);
    await saveDraft({
      content,
      issues,
      usedFields,
      checkContext: { info, sources: post.sources, material, allowedUrls, maxEmoji },
    });
    await deleteUnusedPhotos(db, postId, unused, content);
  } catch (e) {
    const reason = reasonOf(e);
    if (await fail(reason ?? REASONS.unknown)) {
      console.error(`글이 지워져 생성을 마칩니다: ${postId}`);
      return;
    }
    if (!reason) throw e;
  }
}
