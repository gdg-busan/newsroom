'use client';

import { type Block, SECTION_LABELS } from '@/entities/meeting';
import { Textarea } from '@/shared/ui/textarea';
import { useBlockEditing } from '../model/block-editing';

type Props = { meetingId: string; block: Block; email: string };

export function BlockEditor({ meetingId, block, email }: Props) {
  const { text, error, locked, readOnly, onFocus, onChange, onBlur } = useBlockEditing(
    meetingId,
    block,
    email,
  );
  return (
    <div>
      <Textarea
        aria-label={`${SECTION_LABELS[block.section]} 항목`}
        value={text}
        readOnly={readOnly}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      {error && <p role="alert">{error}</p>}
      <p role="status">{locked ? `${block.editingBy}님 편집 중` : ''}</p>
    </div>
  );
}
