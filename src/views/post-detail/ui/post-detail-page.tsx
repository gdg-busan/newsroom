'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { type Event, subscribeEvent } from '@/entities/event';
import {
  deletedEventLabel,
  type Post,
  type PostAction,
  PostStatusTag,
  postColor,
  provisionalTitle,
  stageLabel,
  standaloneLabel,
  subscribePost,
} from '@/entities/post';
import { effectiveLimits, getSettings } from '@/entities/settings';
import { useRegeneratePost, useRequestGeneration } from '@/features/generate-post';
import { useMetaConnection } from '@/features/manage-settings';
import {
  ApprovalActions,
  applyPostAction,
  PostChecks,
  PostEditor,
  PublishRecord,
  PublishStatus,
  savePostEdit,
} from '@/features/review-post';
import { RevisePanel } from '@/features/revise-post';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { canAutoPublish } from '@/shared/lib/meta';
import { useFirestoreQuery } from '@/shared/lib/query';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_TONES, NEWS_COLOR } from '@/shared/ui/event-color';
import { Label } from '@/shared/ui/label';
import { Skeleton } from '@/shared/ui/skeleton';
import { Textarea } from '@/shared/ui/textarea';
import { PostPreview } from '@/widgets/post-preview';

const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;

export function PostDetailPage({ id, cardUrls }: { id: string; cardUrls: string[] }) {
  const post = useFirestoreQuery<Post | null>(['posts', id], (onData, onError) =>
    subscribePost(id, onData, onError),
  );
  if (post.isError)
    return (
      <div className="grid gap-4">
        <h1>글</h1>
        <ErrorState title="글을 불러오지 못했습니다." onRetry={() => window.location.reload()} />
      </div>
    );
  if (post.isPending) return <Skeleton lines={6} />;
  if (post.data === null)
    return (
      <div className="grid max-w-xl gap-4">
        <h1>글</h1>
        <EmptyState
          title="글을 찾을 수 없습니다."
          description="지워졌거나 주소가 바뀐 글일 수 있습니다."
          action={<Link href="/calendar">발행 달력으로 가기</Link>}
        />
      </div>
    );
  // 다시 만들기가 끝나 내용이 바뀌면 편집 입력을 새로 시작한다.
  const key = `${post.data.id}:${post.data.generationStartedAt ?? ''}:${post.data.status === 'generating'}`;
  return <PostDetail key={key} post={post.data} cardUrls={cardUrls} />;
}

function PostDetail({ post, cardUrls }: { post: Post; cardUrls: string[] }) {
  const event = useFirestoreQuery<Event | null>(['events', post.eventId], (onData, onError) => {
    if (post.eventId) return subscribeEvent(post.eventId, onData, onError);
    onData(null);
    return () => {};
  });
  const settings = useQuery({ queryKey: ['settings'], queryFn: getSettings });
  const eventRequest = useRequestGeneration();
  const standaloneRequest = useRegeneratePost();
  const request = post.kind === 'event' ? eventRequest : standaloneRequest;
  const meta = useMetaConnection();
  const [memo, setMemo] = useState(post.operatorMemo);

  const isEvent = post.kind === 'event';
  const eventTitle =
    event.data?.title ?? (post.eventId && event.data === null ? deletedEventLabel(post) : '행사');
  const source = isEvent ? eventTitle : standaloneLabel(post.kind);
  const title = isEvent
    ? `${eventTitle} ${post.stage ? stageLabel(post.stage, post.countdownDay) : ''}`.trim()
    : provisionalTitle(post);
  const tone = EVENT_TONES[postColor(post.kind, event.data?.color, NEWS_COLOR)];
  const act = (action: PostAction) => applyPostAction(post, action);
  const editable = post.status !== 'posted' && post.status !== 'generating';
  const autoInProgress = post.publishMode === 'auto' && post.status !== 'posted';

  return (
    <div className="grid gap-8">
      <div className="grid gap-2.5 border-t-4 pt-4" style={{ borderTopColor: tone.core }}>
        <nav aria-label="현재 위치" className="text-[13px] text-muted">
          <Link href="/calendar" className="text-muted">
            발행 달력
          </Link>{' '}
          / {source}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <PostStatusTag status={post.status} />
          <span className="font-mono text-[13px] text-muted">
            {source} · 만든 시각 {stamp(post.createdAt)}
            {post.scheduledAt && ` · 예약 ${stamp(post.scheduledAt)}`}
          </span>
        </div>
        <h1>{title}</h1>
        {post.status === 'failed' && post.error && <ErrorText role="alert">{post.error}</ErrorText>}
      </div>

      <div className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
        <div className="grid content-start gap-10 lg:col-span-8">
          <PostPreview post={post} cardUrls={cardUrls} />
          {post.content && (
            <RevisePanel
              post={post}
              bannedPhrases={settings.data?.bannedPhrases}
              maxChars={effectiveLimits(settings.data).reviseInstructionMaxChars}
            />
          )}
          {post.content && (
            <PostEditor
              content={post.content}
              updatedAt={post.updatedAt}
              readOnly={!editable}
              onSave={(content) =>
                savePostEdit(post, {
                  content,
                  operatorMemo: memo,
                  bannedPhrases: settings.data?.bannedPhrases ?? [],
                })
              }
            />
          )}
        </div>

        <aside aria-label="검토와 발행" className="grid content-start gap-9 lg:col-span-4">
          <section aria-labelledby="sec-checks">
            <h2 id="sec-checks" className="mb-2 text-base">
              검사 결과
            </h2>
            <p className="mb-1 text-[13px] text-muted">마지막으로 저장한 내용의 검사 결과입니다.</p>
            <PostChecks issues={post.issues} />
          </section>

          <section aria-labelledby="sec-sources" className="grid gap-2">
            <h2 id="sec-sources" className="text-base">
              출처
            </h2>
            {post.sources.length ? (
              <ul className="grid gap-1 text-sm">
                {post.sources.map((s) => (
                  <li key={s} className="break-all">
                    <a href={s}>{s}</a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">출처가 없습니다.</p>
            )}
          </section>

          <section aria-labelledby="sec-memo" className="grid gap-1.5">
            <h2 id="sec-memo" className="text-base">
              <Label htmlFor="post-memo" className="text-base font-bold">
                운영진 메모 (선택)
              </Label>
            </h2>
            <Textarea
              id="post-memo"
              rows={3}
              value={memo}
              readOnly={!editable}
              aria-describedby="memo-help"
              onChange={(e) => setMemo(e.target.value)}
            />
            <span id="memo-help" className="text-[13px] text-muted">
              직접 써 본 경험을 적으면 다시 만들 때 글에 넣습니다. 「수정 저장」을 누르면 검사에
              반영됩니다.
            </span>
          </section>

          <section aria-labelledby="sec-approval" className="grid gap-2.5">
            <h2 id="sec-approval" className="text-base">
              승인
            </h2>
            <ApprovalActions
              post={post}
              onAction={act}
              autoPublishReady={canAutoPublish(meta.data, new Date())}
              onRegenerate={
                post.kind !== 'event'
                  ? () => standaloneRequest.mutate(post.id)
                  : post.eventId && post.stage
                    ? () =>
                        eventRequest.mutate({
                          eventId: post.eventId as string,
                          stage: post.stage as NonNullable<Post['stage']>,
                          // 카운트다운 글은 D-값이 있어야 같은 글을 찾는다.
                          ...(post.countdownDay !== undefined && { day: post.countdownDay }),
                          postId: post.id,
                          operatorMemo: memo,
                        })
                    : undefined
              }
            />
            <div role="status" className="text-[13px] text-muted">
              {request.isPending && '다시 만들고 있습니다'}
              {request.isSuccess && '다시 만들기를 시작했습니다'}
            </div>
            {request.isError && <ErrorText role="alert">{request.error.message}</ErrorText>}
          </section>

          <section aria-labelledby="sec-record" className="grid gap-2.5">
            <h2 id="sec-record" className="text-base">
              {autoInProgress ? '자동 발행' : '게시 기록'}
            </h2>
            {autoInProgress ? (
              <PublishStatus post={post} onAction={act} />
            ) : (
              <PublishRecord post={post} onAction={act} />
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
