'use client';

import { useState } from 'react';
import type { Post, PostAction } from '@/entities/post';
import {
  type ChannelPublish,
  META_ALREADY_PUBLISHED_MESSAGE,
  META_PLATFORM_LABELS,
  META_PLATFORMS,
  META_STALE_PUBLISHED_MESSAGE,
} from '@/shared/lib/meta';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { StatusTag } from '@/shared/ui/status-tag';
import type { StatusTone } from '@/shared/ui/tokens';

function channelTag(
  c: ChannelPublish | null,
  locked: boolean,
): { tone: StatusTone; label: string } {
  if (c?.state === 'published') return { tone: 'posted', label: '게시 완료' };
  if (locked || c?.state === 'container') return { tone: 'generating', label: '게시 중' };
  if (c?.state === 'failed') return { tone: 'failed', label: '실패' };
  return { tone: 'draft', label: '대기' };
}

/** 자동 발행 글의 채널별 상태(대기, 게시 중, 게시 완료, 실패)와 다시 시도·직접 올리기로 바꾸기. */
export function PublishStatus({
  post,
  onAction,
  now = new Date(),
}: {
  post: Post;
  onAction: (action: PostAction) => Promise<void> | void;
  now?: Date;
}) {
  const [error, setError] = useState('');
  const locked = !!post.publish.lockedUntil && Date.parse(post.publish.lockedUntil) > now.getTime();
  const failed = post.status === 'failed';
  // 작업이 잡고 있거나 컨테이너를 만든 채널이 있으면 직접 올리기와 겹쳐 두 번 올라갈 수 있다.
  const publishing =
    (locked && post.status === 'approved') ||
    META_PLATFORMS.some((p) => post.publish[p]?.state === 'container');
  // 올라갔지만 주소를 모르는 채널(예전 내용 포함)은 다시 시도해도 같은 결과다.
  const retryable = !META_PLATFORMS.some((p) => {
    const error = post.publish[p]?.error;
    return error === META_ALREADY_PUBLISHED_MESSAGE || error === META_STALE_PUBLISHED_MESSAGE;
  });

  async function run(action: PostAction) {
    setError('');
    try {
      await onAction(action);
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했습니다. 다시 시도해 주세요');
    }
  }

  return (
    <div className="grid gap-2.5">
      <ul className="grid gap-2 text-sm">
        {META_PLATFORMS.map((p) => {
          const c = post.publish[p];
          const tag = channelTag(c, locked && post.status === 'approved');
          return (
            <li key={p} className="grid gap-1">
              <span className="flex items-center gap-2">
                <span className="font-semibold">{META_PLATFORM_LABELS[p]}</span>
                <StatusTag tone={tag.tone} label={tag.label} />
              </span>
              {c?.state === 'published' && c.permalink && (
                <a href={c.permalink} className="break-all">
                  {META_PLATFORM_LABELS[p]} 게시물
                </a>
              )}
              {c?.state === 'failed' && c.error && <ErrorText>{c.error}</ErrorText>}
            </li>
          );
        })}
      </ul>
      {publishing ? (
        <p className="text-[13px] text-muted">
          게시하는 중에는 직접 올리기로 바꿀 수 없습니다. 작업이 끝나면 결과가 여기에 보입니다.
        </p>
      ) : (
        (failed || post.status === 'approved') && (
          <div className="flex flex-wrap gap-2">
            {failed && retryable && (
              <Button type="button" variant="outline" onClick={() => run({ type: 'retryPublish' })}>
                다시 시도
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => run({ type: 'switchToManual' })}>
              직접 올리기로 바꾸기
            </Button>
          </div>
        )
      )}
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
