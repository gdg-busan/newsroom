import type { Block } from './schema';

export const LOCK_MS = 30_000;

/** 편집자가 없거나, 본인이거나, 만료 시각이 없거나 지났으면 고칠 수 있다. */
export function canEditBlock(block: Block, email: string, now: number): boolean {
  return (
    block.editingBy === null ||
    block.editingBy === email ||
    block.editingUntil === null ||
    block.editingUntil < now
  );
}
