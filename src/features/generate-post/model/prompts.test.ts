import { expect, test } from 'vitest';
import { draftPrompt, type PromptInput, splitPhotoCards, systemPrompt } from './prompts';

const base: PromptInput = {
  kind: 'event',
  stageOrTopic: '모집 오픈',
  material: '',
  info: {},
  sources: [],
  operatorMemo: '',
  styleSamples: [],
  bannedPhrases: [],
};

test('글 종류·단계에 쓸 수 있는 카드 틀만 알려 준다', () => {
  const open = systemPrompt({ ...base, stage: 'recruitOpen' });
  expect(open).toContain('쓸 수 있는 틀: cover, body, info, cta');
  expect(open).toContain('- info:');
  expect(open).not.toContain('- dday:');
  const countdown = systemPrompt({ ...base, stage: 'countdown' });
  expect(countdown).toContain('쓸 수 있는 틀: dday, body, cta');
  expect(countdown).not.toContain('- cover:');
  expect(systemPrompt({ ...base, kind: 'notice' })).toContain('쓸 수 있는 틀: cover, body, cta');
});

test('행사 정보로 그리는 사실은 카드 글에 되풀이하지 말라고 알리고, 재료의 사실은 막지 않는다', () => {
  const open = systemPrompt({ ...base, stage: 'recruitOpen' });
  expect(open).toContain('카드가 <event_info>에서 따로 그립니다');
  expect(open).toContain('highlight');
  expect(systemPrompt({ ...base, kind: 'news' })).not.toContain('<event_info>에 없는 사실');
});

test('사진 글은 카드 틀을 고르지 않고 사진마다 설명 한 줄을 쓴다', () => {
  const photo = systemPrompt({
    ...base,
    stage: 'review',
    photos: [{ ref: { eventId: 'e1', photoId: 'p1' }, jpegBase64: 'x' }],
  });
  expect(photo).not.toContain('쓸 수 있는 틀');
  expect(photo).toContain('photoCaptions');
});

const photo = (photoId: string) => ({ ref: { eventId: 'e1', photoId }, jpegBase64: 'x' });

test('사진 카드 묶음을 알리고 대체 텍스트·설명은 카드마다 하나라고 쓴다', () => {
  const input = {
    ...base,
    stage: 'review' as const,
    photos: ['p1', 'p2', 'p3'].map(photo),
    photoCards: [2, 1],
  };
  const system = systemPrompt(input);
  expect(system).toContain('카드 1: 사진 1·2');
  expect(system).toContain('카드 2: 사진 3');
  expect(system).toContain('개수는 사진 카드 수와 같아야 합니다');
  expect(system).toContain('들어 있는 사진을 모두 설명합니다');
  expect(draftPrompt(input)).toContain('사진 3장');
  expect(draftPrompt(input)).toContain('사진 카드 2장');
});

test('묶음이 없으면 사진마다 카드 한 장이다', () => {
  const system = systemPrompt({ ...base, stage: 'review', photos: ['p1', 'p2'].map(photo) });
  expect(system).toContain('카드 1: 사진 1\n');
  expect(system).toContain('카드 2: 사진 2');
});

test('splitPhotoCards는 장수대로 나누고 남은 사진은 한 장씩 둔다', () => {
  expect(splitPhotoCards([1, 2, 3, 4], [3])).toEqual([[1, 2, 3], [4]]);
  expect(splitPhotoCards([1, 2], [])).toEqual([[1], [2]]);
  expect(splitPhotoCards([1], [2, 2])).toEqual([[1]]);
});
