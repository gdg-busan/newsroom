import type { Metadata } from 'next';
import { POST_KINDS, POST_TABS, type PostTab } from '@/entities/post';
import { PostsListPage } from '@/views/posts-list';

export const metadata: Metadata = {
  title: '글 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function Page({ searchParams }: { searchParams: Promise<Search> }) {
  const q = await searchParams;
  const tab = POST_TABS.find((t) => t.id === one(q.tab))?.id ?? ('waiting' satisfies PostTab);
  const kind = POST_KINDS.find((k) => k === one(q.kind)) ?? 'all';
  return <PostsListPage tab={tab} kind={kind} eventId={one(q.event) || 'all'} />;
}
