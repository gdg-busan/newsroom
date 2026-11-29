import { describe, expect, test } from 'vitest';
import { VOICE_GUIDE, VOICE_PATTERNS } from './voice-guide';

test('기본 문체 기준은 2,000자 이하다', () => {
  expect(VOICE_GUIDE.length).toBeLessThanOrEqual(2000);
});

test('기본 문체 기준에 여섯 절이 있다', () => {
  for (const title of ['원칙', '말투', '피할 표현', '표기', '채널 형식', '참고 출처']) {
    expect(VOICE_GUIDE).toContain(`## ${title}\n`);
  }
});

test('원문을 확인하지 못한 출처는 적지 않는다', () => {
  expect(VOICE_GUIDE).not.toContain('카카오엔터프라이즈');
});

test('개인 지침 경로를 담지 않는다', () => {
  expect(VOICE_GUIDE).not.toContain('agent-guidelines');
  expect(VOICE_GUIDE).not.toContain('~/');
});

// [label, 걸려야 하는 예문, 걸리면 안 되는 예문]
const CASES: [string, string[], string[]][] = [
  [
    '~에 있어서',
    [
      '개발에 있어서는 테스트가 먼저예요',
      '협업에 있어서의 규칙',
      '배포하는 데 있어서 주의할 점',
      '행사 준비에 있어서 중요한 점',
      '발표에 있어서 가장 어려운 부분',
    ],
    [
      '먼 데 있어서 오기 힘들어요',
      '회의실이 2층에 있어서 찾기 쉬워요',
      '있어서 좋았어요',
      '자리가 있어서 다행이에요',
      '행사장이 서면역 근처에 있어서 오기 편해요',
      '집에 있어서 좋았어요',
    ],
  ],
  [
    '~를 가지고 있다',
    ['많은 경험을 가지고 있어요', '기능을 가지고 있는 도구'],
    ['노트북을 가지고 오세요', '노트북을 가지고 있는 분은 챙겨 오세요'],
  ],
  [
    '~되어진다',
    ['자동으로 생성되어집니다', '공개되어진 자료', '공개되어져요'],
    ['준비되어 있어요', '공개되었어요'],
  ],
  ['~에 의해', ['운영진에 의해 결정됐어요', '팀에 의한 발표'], ['주간 회의해요', '회의해 보세요']],
  ['~에서의', ['부산에서의 첫 모임'], ['부산에서 의견을 나눠요']],
  ['~으로의', ['현장으로의 초대', 'Kotlin으로의 전환'], ['앞으로의 일정', '도로의 상태']],
  ['결론적으로', ['결론적으로 좋아요'], ['결론부터 말하면']],
  [
    '이를 통해',
    ['이를 통해 배워요', '이를통해 배워요'],
    ['이를 닦아요', '아이를 통해 들었어요', '길이를 통해 알 수 있어요'],
  ],
  ['정리하자면', ['정리하자면 이래요'], ['자리를 정리해요']],
  [
    '중요한 것은',
    ['중요한 것은 연습이에요', '중요한 점은 연습이에요'],
    [
      '중요한 일정이에요',
      '꼭 중요한 것은 아니에요',
      '꼭 중요한 것은 아닙니다',
      '중요한 것은 아닌 듯해요',
    ],
  ],
  ['핵심은', ['핵심은 속도예요'], ['핵심 기능을 봐요']],
];

describe.each(CASES)('%s', (label, hits, misses) => {
  const pattern = VOICE_PATTERNS.find((p) => p.label === label);
  test('패턴이 있다', () => expect(pattern).toBeDefined());
  test.each(hits)('「%s」에 걸린다', (s) => expect(pattern?.re.test(s)).toBe(true));
  test.each(misses)('「%s」에 걸리지 않는다', (s) => expect(pattern?.re.test(s)).toBe(false));
});

test('패턴 id는 겹치지 않는다', () => {
  const ids = VOICE_PATTERNS.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});
