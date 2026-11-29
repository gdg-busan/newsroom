import { expect, test } from 'vitest';
import { makeEvent } from '@/entities/event/@x/post';
import { makeSurvey } from '@/entities/survey/@x/post';
import { cardFacts } from './card-facts';
import { makePost } from './factories';

const confirmed = (value: string) => ({ value, confirmed: true });

test('공개 확정 값으로 사실 칸을 채운다', () => {
  const event = makeEvent({
    name: confirmed('가상 빌더 데이'),
    date: confirmed('2026-12-12'),
    startTime: confirmed('14:00'),
    venue: confirmed('가상홀 3층'),
    audience: confirmed('주니어 개발자'),
    capacity: confirmed('40명'),
    signupUrl: confirmed('https://example.test/signup'),
    signupCloses: confirmed('2026-12-05'),
  });
  expect(
    cardFacts({
      event,
      post: makePost({ stage: 'countdown', countdownDay: 5 }),
      survey: null,
      registeredCount: null,
    }),
  ).toEqual({
    year: '2026',
    dateLine: '12월 12일 (토)',
    timeLine: '14:00',
    venue: '가상홀 3층',
    audience: '주니어 개발자',
    capacity: '40명',
    signup: { hasLink: true, closes: '12월 5일 (토)' },
    dday: 5,
    eventName: '가상 빌더 데이',
  });
});

test('확정하지 않은 날짜·장소는 빠진다', () => {
  const event = makeEvent({
    name: confirmed('가상 빌더 데이'),
    date: { value: '2026-12-12', confirmed: false },
    venue: { value: '가상홀', confirmed: false },
  });
  const facts = cardFacts({ event, post: makePost(), survey: null, registeredCount: null });
  expect(facts.year).toBeUndefined();
  expect(facts.dateLine).toBeUndefined();
  expect(facts.venue).toBeUndefined();
  expect(facts.signup).toBeUndefined();
  expect(facts.eventName).toBe('가상 빌더 데이');
});

test('설문이 없으면 숫자에 설문 값이 없고 신청 인원만 있다', () => {
  const facts = cardFacts({
    event: makeEvent(),
    post: makePost(),
    survey: null,
    registeredCount: 38,
  });
  expect(facts.stats).toEqual([{ label: '신청', value: '38' }]);
});

test('설문이 있으면 응답 수·전반 만족도·재참여 의향을 숫자로 쓴다', () => {
  const facts = cardFacts({
    event: makeEvent(),
    post: makePost(),
    survey: makeSurvey(),
    registeredCount: null,
  });
  expect(facts.stats).toEqual([
    { label: '설문 응답', value: '4' },
    { label: '만족도 / 5', value: '4.3' },
    { label: '재참여 의향', value: '75%' },
  ]);
});

test('설문과 신청 인원이 모두 있으면 신청 인원을 마지막에 쓴다', () => {
  const facts = cardFacts({
    event: makeEvent(),
    post: makePost(),
    survey: makeSurvey(),
    registeredCount: 38,
  });
  expect(facts.stats?.map((s) => s.label)).toEqual([
    '설문 응답',
    '만족도 / 5',
    '재참여 의향',
    '신청',
  ]);
});

test('숫자가 하나도 없으면 stats가 없다', () => {
  expect(
    cardFacts({ event: makeEvent(), post: makePost(), survey: null, registeredCount: null }).stats,
  ).toBeUndefined();
});

test('행사 없는 글은 종류 이름을 행사명 자리에 쓴다', () => {
  const facts = cardFacts({
    event: null,
    post: makePost({ kind: 'news', eventId: null, stage: null }),
    survey: null,
    registeredCount: null,
  });
  expect(facts).toEqual({ eventName: '빌더 노트' });
});
