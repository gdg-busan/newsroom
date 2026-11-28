'use client';

import { useSetAtom } from 'jotai';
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
const LOST = '편집 잠금을 잃어 저장하지 못했습니다. 다시 눌러 편집해 주세요.';
const FAILED = '저장하지 못했습니다. 다시 시도해 주세요.';

/**
 * 블록 하나의 잠금·저장 흐름. 포커스에서 잠그고(확인될 때까지 읽기 전용),
 * 입력은 디바운스해 저장하며, 블러·언마운트에서 마지막 저장 뒤 푼다.
 */
export function useBlockEditing(meetingId: string, block: Block, email: string) {
  const setEditingId = useSetAtom(editingBlockIdAtom);
  const [text, setText] = useState(block.text);
  const [error, setError] = useState('');
  // 'claiming': 잠금 확인 중, 'editing': 잠금 보유, 'stopped': 잠금을 잃음(다시 포커스하면 풀림)
  const [phase, setPhase] = useState<'idle' | 'claiming' | 'editing' | 'stopped'>('idle');
  const held = useRef(false);
  const focused = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const renewTimer = useRef<ReturnType<typeof setInterval>>(undefined);
  const pending = useRef<string | null>(null);

  // 잠금을 쥐고 있는 동안에는 다른 사람의 변경을 받지 않는다.
  useEffect(() => {
    if (!held.current) setText(block.text);
  }, [block.text]);

  function clearTimers() {
    clearTimeout(saveTimer.current);
    clearInterval(renewTimer.current);
    saveTimer.current = renewTimer.current = undefined;
  }

  /** 잠금을 잃었으니 대기 중인 저장을 버리고 편집을 멈춘다. */
  function stop() {
    clearTimers();
    pending.current = null;
    held.current = false;
    setEditingId((id) => (id === block.id ? null : id));
    setPhase('stopped');
    setError(LOST);
  }

  async function save(value: string) {
    try {
      if (!(await saveBlockText(meetingId, block.id, value, email))) stop();
    } catch {
      setError(FAILED);
    }
  }

  async function end() {
    clearTimers();
    const value = pending.current;
    pending.current = null;
    if (value !== null) await save(value);
    if (!held.current) return;
    held.current = false;
    setEditingId((id) => (id === block.id ? null : id));
    setPhase('idle');
    await releaseBlock(meetingId, block.id, email).catch(() => setError(FAILED));
  }

  const endRef = useRef(end);
  endRef.current = end;
  // biome-ignore lint/correctness/useExhaustiveDependencies: clearTimers는 ref만 쓴다
  useEffect(
    () => () => {
      focused.current = false;
      clearTimers();
      if (held.current) void endRef.current();
    },
    [],
  );

  async function renew() {
    try {
      if (!(await claimBlock(meetingId, block.id, email))) stop();
    } catch {
      stop();
    }
  }

  const lockedByOther = phase !== 'editing' && !canEditBlock(block, email, Date.now());
  return {
    text,
    error,
    locked: lockedByOther,
    readOnly: lockedByOther || phase === 'claiming' || phase === 'stopped',
    async onFocus() {
      focused.current = true;
      setError('');
      setPhase('claiming');
      let claimed = false;
      try {
        claimed = await claimBlock(meetingId, block.id, email);
      } catch {
        setError(FAILED);
      }
      if (!claimed) return setPhase('idle');
      if (!focused.current) {
        // 잠금을 기다리는 사이 포커스가 나갔다.
        setPhase('idle');
        await releaseBlock(meetingId, block.id, email).catch(() => undefined);
        return;
      }
      held.current = true;
      setEditingId(block.id);
      setPhase('editing');
      clearInterval(renewTimer.current);
      renewTimer.current = setInterval(renew, RENEW_MS);
    },
    onChange(value: string) {
      if (!held.current) return;
      setText(value);
      pending.current = value;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        pending.current = null;
        void save(value);
      }, SAVE_DEBOUNCE_MS);
    },
    async onBlur() {
      focused.current = false;
      if (held.current) await end();
      else if (phase === 'stopped') setPhase('idle');
    },
  };
}
