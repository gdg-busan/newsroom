import { StatusTag } from '@/shared/ui/status-tag';
import { type PostStatus, STATUS_LABELS } from '../model/schema';

export function PostStatusTag({ status }: { status: PostStatus }) {
  return <StatusTag tone={status} label={STATUS_LABELS[status]} />;
}
