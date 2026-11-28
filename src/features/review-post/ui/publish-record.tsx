'use client';

import { useState } from 'react';
import type { Post, PostAction } from '@/entities/post';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

/** 직접 올린 게시물 주소를 남기면 게시 완료가 된다. 이미 게시했으면 남긴 주소를 보여 준다. */
export function PublishRecord({
  post,
  onAction,
}: {
  post: Post;
  onAction: (action: PostAction) => Promise<void> | void;
}) {
  // 자동 발행에서 한 채널만 올라갔으면 받은 주소를 채워 둔다.
  const [instagram, setInstagram] = useState(post.publish.instagram?.permalink ?? '');
  const [threads, setThreads] = useState(post.publish.threads?.permalink ?? '');
  const [error, setError] = useState('');

  if (post.status === 'posted') {
    return (
      <ul className="grid gap-1 text-sm">
        {post.publishedUrls.instagram && (
          <li>
            <a href={post.publishedUrls.instagram}>인스타그램 게시물</a>
          </li>
        )}
        {post.publishedUrls.threads && (
          <li>
            <a href={post.publishedUrls.threads}>스레드 게시물</a>
          </li>
        )}
      </ul>
    );
  }
  const enabled = post.status === 'approved';

  async function record() {
    setError('');
    try {
      await onAction({ type: 'markPosted', urls: { instagram, threads } });
    } catch (e) {
      setError(e instanceof Error ? e.message : '기록하지 못했습니다. 다시 시도해 주세요');
    }
  }

  return (
    <div className="grid gap-2.5">
      <p id="record-help" className="text-[13px] text-muted">
        {enabled
          ? '예약 시간에 직접 올린 뒤 주소를 남깁니다.'
          : '승인한 뒤 예약 시간에 직접 올리고 주소를 남깁니다.'}
      </p>
      <Label htmlFor="post-ig">인스타그램 게시물 주소</Label>
      <Input
        id="post-ig"
        placeholder="https://www.instagram.com/p/…"
        value={instagram}
        disabled={!enabled}
        aria-describedby="record-help"
        onChange={(e) => setInstagram(e.target.value)}
      />
      <Label htmlFor="post-th">스레드 게시물 주소</Label>
      <Input
        id="post-th"
        placeholder="https://www.threads.com/@…/post/…"
        value={threads}
        disabled={!enabled}
        aria-describedby="record-help"
        onChange={(e) => setThreads(e.target.value)}
      />
      <div>
        <Button type="button" variant="outline" disabled={!enabled} onClick={record}>
          게시 완료로 기록
        </Button>
      </div>
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
