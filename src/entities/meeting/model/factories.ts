import type { Block } from './schema';

export function makeBlock(overrides: Partial<Block> = {}): Block {
  return {
    id: 'b1',
    section: 'memo',
    order: 0,
    text: '',
    authorEmail: 'a@gdg.dev',
    updatedAt: 0,
    editingBy: null,
    editingUntil: null,
    ...overrides,
  };
}
