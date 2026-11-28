'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Event } from '@/entities/event';
import {
  EVENT_STAGES,
  type EventStage,
  isStaleGeneration,
  type Post,
  PostStatusTag,
  STAGE_LABELS,
  subscribePosts,
} from '@/entities/post';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { useRequestGeneration } from '../api/use-request-generation';

/** 카운트다운은 D-값마다 글이 있어 자동 일정 표에서만 만든다. */
const STAGES = EVENT_STAGES.filter((s) => s !== 'countdown');

/** 행사 단계마다 글 상태와 「초안 만들기」 버튼을 보여 준다. */
export function StagePosts({ event }: { event: Event }) {
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: event.id }], (onData, onError) =>
    subscribePosts({ eventId: event.id }, onData, onError),
  );
  const request = useRequestGeneration();
  const [memos, setMemos] = useState<Partial<Record<EventStage, string>>>({});

  if (posts.isError) return <ErrorText role="alert">게시글을 불러오지 못했습니다.</ErrorText>;
  if (posts.isPending) return <p className="text-sm text-muted">불러오는 중입니다.</p>;

  return (
    <ul>
      {STAGES.map((stage) => {
        const label = STAGE_LABELS[stage];
        const post = posts.data.find((p) => p.stage === stage);
        const stale = !!post && isStaleGeneration(post);
        const generating = post?.status === 'generating' && !stale;
        const asking = request.isPending && request.variables?.stage === stage;
        const requestError = request.isError && request.variables?.stage === stage;
        const memo = memos[stage] ?? post?.operatorMemo ?? '';
        const memoId = `memo-${stage}`;
        return (
          <li key={stage} className="grid gap-2 border-t border-line py-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm">{label}</h3>
              {post ? (
                <PostStatusTag status={post.status} />
              ) : (
                <span className="text-sm text-muted">없음</span>
              )}
            </div>
            {post && (
              <Link href={`/posts/${post.id}`} aria-label={`${label} 글 보기`} className="text-sm">
                글 보기
              </Link>
            )}
            <div role="status">
              {(generating || asking) && (
                <p className="text-sm text-muted">{label} 글을 만드는 중입니다</p>
              )}
            </div>
            {stale && (
              <p className="text-sm text-muted">작업이 멈춘 것 같습니다. 다시 만들 수 있습니다</p>
            )}
            {post?.status === 'failed' && post.error && (
              <ErrorText role="alert">{post.error}</ErrorText>
            )}
            {requestError && <ErrorText role="alert">{request.error.message}</ErrorText>}
            <Label htmlFor={memoId}>{label} 운영진 메모(선택)</Label>
            <Input
              id={memoId}
              value={memo}
              onChange={(e) => setMemos((m) => ({ ...m, [stage]: e.target.value }))}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${label} 초안 만들기`}
              disabled={generating || asking}
              onClick={() =>
                request.mutate({ eventId: event.id, stage, postId: post?.id, operatorMemo: memo })
              }
            >
              초안 만들기
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
