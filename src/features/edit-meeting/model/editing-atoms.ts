import { atom } from 'jotai';

/** 이 브라우저에서 편집 중인 블록 id. */
export const editingBlockIdAtom = atom<string | null>(null);
