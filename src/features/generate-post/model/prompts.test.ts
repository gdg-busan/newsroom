import { expect, test } from 'vitest';
import { type PromptInput, systemPrompt } from './prompts';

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
