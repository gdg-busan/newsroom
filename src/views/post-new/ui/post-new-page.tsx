'use client';

import { useRouter } from 'next/navigation';
import { type Event, subscribeEvents } from '@/entities/event';
import { type Post, subscribeAllPosts } from '@/entities/post';
import { effectiveLimits } from '@/entities/settings';
import { NewPostForm, useCreatePost } from '@/features/create-post';
import { useSettings } from '@/features/manage-settings';
import { useFirestoreQuery } from '@/shared/lib/query';
import { ErrorState } from '@/shared/ui/error-state';
import { Skeleton } from '@/shared/ui/skeleton';

export function PostNewPage() {
  const router = useRouter();
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const posts = useFirestoreQuery<Post[]>(['posts', 'all'], subscribeAllPosts);
  const settings = useSettings();
  const create = useCreatePost();
  const loads = [events, posts, settings];

  return (
    <div className="grid max-w-2xl gap-6">
      <h1>새 글</h1>
      {loads.some((l) => l.isError) ? (
        <ErrorState
          title="새 글에 필요한 정보를 불러오지 못했습니다."
          onRetry={() => window.location.reload()}
        />
      ) : loads.some((l) => l.isPending) ? (
        <Skeleton lines={6} />
      ) : (
        <NewPostForm
          events={events.data ?? []}
          posts={posts.data ?? []}
          memoMaxChars={effectiveLimits(settings.data).memoMaxChars}
          instructionMaxChars={effectiveLimits(settings.data).reviseInstructionMaxChars}
          pending={create.isPending || create.isSuccess}
          error={create.error?.message}
          onSubmit={(request) =>
            create.mutate(request, { onSuccess: ({ postId }) => router.push(`/posts/${postId}`) })
          }
        />
      )}
    </div>
  );
}
