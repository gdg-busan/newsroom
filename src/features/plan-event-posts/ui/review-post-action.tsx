'use client';

import { useState } from 'react';
import type { Event } from '@/entities/event';
import { type Post, stageLabel, stagePostId, subscribePosts } from '@/entities/post';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { ErrorText } from '@/shared/ui/error-text';
import { blockedReason } from '../model/blocked-reason';
import type { CreateRequest } from './schedule-table';

const LABEL = '후기 글 만들기';

/**
 * 「후기 재료」의 「후기 글 만들기」(명세 §2). 후기 글이 없으면 바로 만들고, 게시 전 글이 있으면
 * 「게시글」 표와 같이 「정말 다시 만들기」로 한 번 더 확인한다. 다시 만들 수 없는 글이면 막고 이유를 보인다.
 */
export function ReviewPostAction({
  event,
  onCreate,
}: {
  event: Event;
  onCreate: (request: CreateRequest) => Promise<unknown>;
}) {
  // 「게시글」 표와 같은 키라 같은 화면에서 캐시를 함께 쓴다.
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: event.id }], (onData, onError) =>
    subscribePosts({ eventId: event.id }, onData, onError),
  );
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (posts.isPending || posts.isError) return null;
  const postId = stagePostId(event.id, 'review');
  const post = posts.data.find((p) => p.id === postId);
  const blocked = post ? blockedReason(post, Date.now()) : null;
  const name = stageLabel('review');
  const blockedId = 'review-post-blocked';

  async function create() {
    setStatus('');
    setError('');
    setBusy(true);
    try {
      await onCreate({
        stage: 'review',
        postId,
        operatorMemo: post?.operatorMemo ?? '',
        ...(!post && { onlyIfMissing: true as const }),
      });
      setStatus(`${name} 초안을 만들기 시작했습니다`);
    } catch (e) {
      setError(`${name}: ${e instanceof Error && e.message ? e.message : '저장하지 못했습니다'}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-2">
      {post ? (
        <ConfirmAction
          label={LABEL}
          confirmLabel="정말 다시 만들기"
          blockedBy={blocked ? blockedId : undefined}
          onConfirm={create}
        />
      ) : (
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={create}>
          {LABEL}
        </Button>
      )}
      {blocked && (
        <p id={blockedId} className="text-[13px] text-muted">
          {blocked}
        </p>
      )}
      {/* 빈 안내 영역이 격자 칸을 차지해 간격이 생기지 않게 한 칸으로 묶는다. */}
      <div>
        <p role="status" className="text-[13px] text-muted">
          {status}
        </p>
        <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
      </div>
    </div>
  );
}
