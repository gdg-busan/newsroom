'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { flushSync } from 'react-dom';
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
  APPROVAL_ACTIONS_ID,
  APPROVAL_WHEN_ID,
  ApprovalActions,
  applyPostAction,
  canApprove,
  hasApprovalActions,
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
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_TONES, NEWS_COLOR } from '@/shared/ui/event-color';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Textarea } from '@/shared/ui/textarea';
import { CardPreview, CopyTextButtons, PostPreview, useCopyNotice } from '@/widgets/post-preview';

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
          action={<Link href="/posts">글 목록으로 가기</Link>}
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
  const { notice, copy } = useCopyNotice();
  const [tab, setTab] = useState('edit');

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

  const regenerate =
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
        : undefined;
  const regenerateState = request.isPending
    ? 'pending'
    : request.isSuccess
      ? 'success'
      : request.isError
        ? { error: request.error.message }
        : 'idle';
  // 넓은 화면에서는 탭 없이 모든 탭 내용을 두 열로 보인다. 좁은 화면에서는 고른 탭만 보이고,
  // 아래 고정 바에 가리지 않게 아래 여백을 둔다.
  const tabPanel = 'grid min-w-0 content-start gap-6 max-lg:pb-24 data-[state=inactive]:hidden';
  // 좁은 화면의 아래 고정 바. 넓은 화면에서는 승인 패널이 늘 보이므로 쓰지 않는다.
  const bottomBar =
    'max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-40 max-lg:flex-nowrap max-lg:border-t max-lg:border-line max-lg:bg-sheet max-lg:px-4 max-lg:pt-3 max-lg:pb-[max(12px,env(safe-area-inset-bottom))] max-lg:shadow-[0_-4px_12px_rgba(24,24,27,0.06)] max-lg:[&>button]:h-11 max-lg:[&>button]:flex-1';
  const showApproval = hasApprovalActions(post.status);
  function goToApproval() {
    // 탭을 먼저 그려야 숨어 있던 입력에 포커스를 옮길 수 있다.
    flushSync(() => setTab('approve'));
    const target =
      document.getElementById(APPROVAL_WHEN_ID) ??
      document.getElementById(APPROVAL_ACTIONS_ID)?.querySelector('button');
    target?.focus();
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2.5 border-t-4 pt-4" style={{ borderTopColor: tone.core }}>
        <nav aria-label="현재 위치" className="text-[13px] text-muted">
          <Link href="/posts" className="text-muted">
            글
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
        {/* 복사 결과를 늘 같은 자리에서 읽어 주도록 항상 렌더링한다. */}
        <p role="status" className="min-h-5 text-sm text-muted">
          {notice}
        </p>
      </div>

      <Tabs
        value={tab}
        onValueChange={setTab}
        className="lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start lg:gap-8"
      >
        <TabsList className="lg:hidden">
          <TabsTrigger value="preview">미리보기</TabsTrigger>
          <TabsTrigger value="edit">편집</TabsTrigger>
          <TabsTrigger value="approve">승인</TabsTrigger>
        </TabsList>

        <TabsContent value="preview" forceMount className={`${tabPanel} lg:hidden`}>
          <PostPreview post={post} cardUrls={cardUrls} onCopy={copy} />
        </TabsContent>

        <TabsContent
          value="edit"
          forceMount
          className={`${tabPanel} lg:data-[state=inactive]:grid`}
        >
          {post.content ? (
            <PostEditor
              kind={post.kind}
              stage={post.stage}
              content={post.content}
              updatedAt={post.updatedAt}
              readOnly={!editable}
              renderSlidePreview={(i) => (
                <CardPreview post={post} index={i} cardUrl={cardUrls[i]} onCopy={copy} />
              )}
              bodyActions={<CopyTextButtons post={post} onCopy={copy} />}
              onSave={(content) =>
                savePostEdit(post, {
                  content,
                  operatorMemo: memo,
                  bannedPhrases: settings.data?.bannedPhrases ?? [],
                })
              }
            />
          ) : (
            <p>아직 만든 내용이 없습니다</p>
          )}
          <RevisePanel
            post={post}
            bannedPhrases={settings.data?.bannedPhrases}
            maxChars={effectiveLimits(settings.data).reviseInstructionMaxChars}
            onRegenerate={regenerate}
            regenerateState={regenerateState}
          />
        </TabsContent>

        <TabsContent
          value="approve"
          forceMount
          className={`${tabPanel} lg:sticky lg:top-4 lg:data-[state=inactive]:grid`}
        >
          <Panel title="승인">
            <div className="grid gap-5">
              <div className="grid gap-1">
                <h3 className="text-[15px] font-semibold">검사 결과</h3>
                <p className="text-[13px] text-muted">마지막으로 저장한 내용의 검사 결과입니다.</p>
                <PostChecks issues={post.issues} />
              </div>
              <ApprovalActions
                post={post}
                onAction={act}
                autoPublishReady={canAutoPublish(meta.data, new Date())}
                // 좁은 화면에서는 승인·반려 버튼 줄을 화면 아래에 고정한다.
                actionsClassName={bottomBar}
              />
            </div>
          </Panel>

          <Panel
            title={
              <Label htmlFor="post-memo" className="text-lg leading-[26px] font-semibold">
                운영진 메모 (선택)
              </Label>
            }
          >
            <div className="grid gap-1.5">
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
            </div>
          </Panel>

          <Panel title={autoInProgress ? '자동 발행' : '게시 기록'}>
            {autoInProgress ? (
              <PublishStatus post={post} onAction={act} />
            ) : (
              <PublishRecord post={post} onAction={act} />
            )}
          </Panel>

          <Panel title="출처">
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
          </Panel>
        </TabsContent>
      </Tabs>

      {/* 「미리보기」「편집」 탭에서도 승인으로 바로 간다. 「승인」 탭에서는 승인·반려 줄이 이 자리에 붙는다. */}
      {showApproval && tab !== 'approve' && (
        <div className={`flex lg:hidden ${bottomBar}`}>
          {/* 이미 승인한 글(승인 취소·반려만 있음)에는 승인을 권하지 않는다. */}
          {canApprove(post.status) ? (
            <Button type="button" onClick={goToApproval}>
              승인하기
            </Button>
          ) : (
            <Button type="button" variant="outline" onClick={goToApproval}>
              승인 탭 열기
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
