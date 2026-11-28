'use client';

import { LockKeyhole } from 'lucide-react';
import { type Block, SECTION_LABELS } from '@/entities/meeting';
import { ErrorText } from '@/shared/ui/error-text';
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
    <div className="grid gap-1.5">
      <Textarea
        aria-label={`${SECTION_LABELS[block.section]} 항목`}
        value={text}
        readOnly={readOnly}
        onFocus={onFocus}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <div role="status">
        {locked && (
          <p className="flex items-center gap-1.5 text-[13px] text-muted">
            <LockKeyhole aria-hidden="true" className="size-3.5 shrink-0" />
            {`${block.editingBy}님 편집 중`}
          </p>
        )}
      </div>
    </div>
  );
}
