import {
  BellRing,
  CalendarDays,
  type LucideIcon,
  Megaphone,
  Newspaper,
  UserRound,
} from 'lucide-react';
import { Tag } from '@/shared/ui/tag';
import { POST_KIND_LABELS, type PostKind } from '../model/schema';

const ICONS: Record<PostKind, LucideIcon> = {
  event: CalendarDays,
  news: Newspaper,
  recruit: Megaphone,
  teamIntro: UserRound,
  notice: BellRing,
};

export function PostKindTag({ kind }: { kind: PostKind }) {
  return <Tag icon={ICONS[kind]} label={POST_KIND_LABELS[kind]} />;
}
