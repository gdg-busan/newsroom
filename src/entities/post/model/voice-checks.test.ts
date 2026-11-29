import { expect, test } from 'vitest';
import { type PostContent, sampleContent } from '..';
import { countEmoji, findVoiceIssues, maxEmojiFromSamples } from './voice-checks';

const withCaption = (caption: string, threads = '스레드 글'): PostContent => {
  const c = sampleContent();
  c.instagram.caption = caption;
  c.threads.text = threads;
  return c;
};
const issuesOf = (c: PostContent, maxEmoji = 3) => findVoiceIssues(c, { maxEmoji }).issues;

test('번역투를 찾고 걸린 원문 조각을 돌려준다', () => {
  const got = findVoiceIssues(withCaption('행사 준비에 있어서 중요한 점'), { maxEmoji: 3 });
  expect(got.issues).toEqual(['번역투 「~에 있어서」를 썼습니다']);
  expect(got.matched).toEqual(['에 있어서 중요']);
});

test('상투 표현은 받침에 맞춰 을/를을 붙인다', () => {
  expect(issuesOf(withCaption('결론적으로 핵심은 연습이에요'))).toEqual([
    '상투 표현 「결론적으로」를 썼습니다',
    '상투 표현 「핵심은」을 썼습니다',
  ]);
});

test('인용 안의 글자는 검사하지 않는다', () => {
  for (const q of [
    '「AI에 있어서의 윤리」',
    '『AI에 있어서의 윤리』',
    '"AI에 있어서의 윤리"',
    "'AI에 있어서의 윤리'",
    '“AI에 있어서의 윤리”',
  ]) {
    expect(issuesOf(withCaption(`이번 발표는 ${q}예요`)), q).toEqual([]);
  }
  expect(issuesOf(withCaption('AI에 있어서의 윤리를 다뤄요'))).toHaveLength(1);
});

test('합니다체와 해요체가 각각 2문장 이상이면 섞였다고 본다', () => {
  const mixed = '모임을 엽니다. 신청을 받습니다. 같이 해요! 노트북을 챙겨 오세요';
  expect(issuesOf(withCaption(mixed))).toEqual(['캡션에 합니다체와 해요체가 섞였습니다']);
  expect(issuesOf(withCaption('모임을 엽니다. 같이 해요.'))).toEqual([]);
  expect(issuesOf(withCaption('캡션', mixed))).toEqual([
    '스레드 본문에 합니다체와 해요체가 섞였습니다',
  ]);
});

test('명사로 끝나는 안내 줄은 해요체로 세지 않는다', () => {
  const caption = '모임을 엽니다. 신청을 받습니다.\n준비물: 노트북 필요\n일정 개요\n주요 내용';
  expect(issuesOf(withCaption(caption))).toEqual([]);
  // 해요체 어미는 그대로 센다.
  expect(
    issuesOf(withCaption('모임을 엽니다. 신청을 받습니다. 같이 가요. 사진도 찍어요. 그렇죠')),
  ).toEqual(['캡션에 합니다체와 해요체가 섞였습니다']);
});

test('종결어미는 문장 끝 형태만 센다', () => {
  // 문장 가운데의 「합니다」·「요」는 세지 않는다.
  expect(
    issuesOf(withCaption('준비합니다만 늦어요. 필요하면 말해요\n합니다 같은 말도 써요')),
  ).toEqual([]);
});

test('캡션 해시태그는 3개까지', () => {
  expect(issuesOf(withCaption('모임 소식 #a #b #c'))).toEqual([]);
  expect(issuesOf(withCaption('모임 소식 #a #b #c #d #e'))).toEqual([
    '해시태그가 5개입니다(3개까지)',
  ]);
  // 숫자만 있는 회차 표기와 키캡 이모지는 해시태그가 아니다.
  expect(issuesOf(withCaption('Build with AI #2 소식 #1 #a #b #c'))).toEqual([]);
  expect(issuesOf(withCaption('#️⃣ 모임 #a #b #c'))).toEqual([]);
  // 링크 속 `#`는 해시태그가 아니다.
  expect(issuesOf(withCaption('https://gdg.example/#a #b #c #d'))).toEqual([]);
});

test('캡션 이모지는 문체 샘플의 최대 개수까지, 샘플이 없으면 3개까지', () => {
  const c = withCaption('모임 🎉🎉 소식 🚀🚀 ❤️👩‍💻');
  expect(issuesOf(c, 2)).toEqual(['이모지가 6개입니다(문체 샘플 최대 2개)']);
  expect(issuesOf(c, maxEmojiFromSamples([]))).toEqual(['이모지가 6개입니다(3개까지)']);
  expect(issuesOf(c, 6)).toEqual([]);
});

test('인용 지우기와 관계없이 이모지·해시태그는 캡션 원문으로 센다', () => {
  expect(issuesOf(withCaption("Let's go 🎉🎉🎉🎉 #a #b #c #d it's fun"))).toEqual([
    '해시태그가 4개입니다(3개까지)',
    '이모지가 4개입니다(3개까지)',
  ]);
});

test('이모지는 글자 단위로 센다', () => {
  expect(countEmoji('👩‍💻 ❤️ 👍🏽 a © 1')).toBe(3);
  expect(maxEmojiFromSamples([{ text: '🎉' }, { text: '🎉🚀' }, { text: '' }])).toBe(2);
  expect(maxEmojiFromSamples([{ text: '이모지 없음' }])).toBe(0);
});
