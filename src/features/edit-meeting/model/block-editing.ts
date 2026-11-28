'use client';

import { useAtom } from 'jotai';
import { useEffect, useRef, useState } from 'react';
import {
  type Block,
  canEditBlock,
  claimBlock,
  releaseBlock,
  saveBlockText,
} from '@/entities/meeting';
import { editingBlockIdAtom } from './editing-atoms';

const SAVE_DEBOUNCE_MS = 500;
const RENEW_MS = 10_000;

/** 블록 하나의 잠금·저장 흐름. 포커스에서 잠그고, 입력은 디바운스해 저장하며, 블러에서 푼다. */
export function useBlockEditing(meetingId: string, block: Block, email: string) {
  const [editingId, setEditingId] = useAtom(editingBlockIdAtom);
  const [text, setText] = useState(block.text);
  const editing = editingId === block.id;
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const renewTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const pending = useRef<string | null>(null);
  const [error, setError] = useState('');

  // 편집 중이 아닐 때만 다른 사람의 변경을 받는다.
  useEffect(() => {
    if (!editing) setText(block.text);
  }, [block.text, editing]);

  useEffect(
    () => () => {
      clearTimeout(saveTimer.current);
      clearInterval(renewTimer.current);
    },
    [],
  );

  async function guard(action: () => Promise<unknown>) {
    try {
      await action();
      setError('');
    } catch {
      setError('저장하지 못했습니다. 다시 시도해 주세요.');
    }
  }

  function flush() {
    clearTimeout(saveTimer.current);
    if (pending.current === null) return;
    const value = pending.current;
    pending.current = null;
    return guard(() => saveBlockText(meetingId, block.id, value, email));
  }

  return {
    text,
    error,
    locked: !editing && !canEditBlock(block, email, Date.now()),
    async onFocus() {
      await guard(async () => {
        if (!(await claimBlock(meetingId, block.id, email))) return;
        setEditingId(block.id);
        renewTimer.current = setInterval(
          () => claimBlock(meetingId, block.id, email).catch(() => undefined),
          RENEW_MS,
        );
      });
    },
    onChange(value: string) {
      setText(value);
      pending.current = value;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
    },
    async onBlur() {
      clearInterval(renewTimer.current);
      setEditingId((id) => (id === block.id ? null : id));
      await flush();
      await guard(() => releaseBlock(meetingId, block.id, email));
    },
  };
}
