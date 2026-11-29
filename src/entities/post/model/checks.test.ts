import { expect, test } from 'vitest';
import {
  allText,
  DEFAULT_BANNED_PHRASES,
  findBannedPhrases,
  findEmptyFields,
  findFactMismatches,
  findLengthIssues,
  findMissingAlt,
  findUnbackedFirstPerson,
  fixDisallowedLayouts,
  runChecks,
  sampleContent,
  samplePhotoContent,
} from '..';

test('확정 날짜와 다른 날짜를 찾는다', () => {
  expect(
    findFactMismatches('11월 22일 엘리스랩에서 만나요', { date: '2026-11-21' }, []),
  ).toHaveLength(1);
  expect(findFactMismatches('11월 21일 엘리스랩에서 만나요', { date: '2026-11-21' }, [])).toEqual(
    [],
  );
});

test('여러 날짜 표기를 확정 날짜와 비교한다', () => {
  const info = { date: '2026-11-21' };
  for (const ok of [
    '2026년 11월 21일(토)',
    '11월21일',
    '11/21 토요일',
    '2026-11-21',
    '2026.11.21',
    '2026.11.21.',
  ]) {
    expect(findFactMismatches(ok, info, []), ok).toEqual([]);
  }
  for (const bad of [
    '2025년 11월 21일',
    '11/22(토)',
    '11/22에',
    '2026-11-22',
    '2026.12.21',
    '12월 1일',
  ]) {
    expect(findFactMismatches(bad, info, []), bad).toHaveLength(1);
  }
});

test('확정 날짜가 없으면 날짜를 검사하지 않는다', () => {
  expect(findFactMismatches('11월 22일 공개된 Gemini 소식', {}, [])).toEqual([]);
});

test('링크 안의 숫자를 날짜로 읽지 않는다', () => {
  const url = 'https://blog.google/2026/11/22/gemini';
  expect(findFactMismatches(`원문: ${url}`, { date: '2026-11-21' }, [url])).toEqual([]);
});

test('허용되지 않은 링크를 찾는다', () => {
  const info = { signupUrl: 'https://ticketa.co/e/abc' };
  expect(findFactMismatches('신청: https://ticketa.co/e/abc', info, [])).toEqual([]);
  expect(findFactMismatches('자세히: https://example.com/x', info, [])).toHaveLength(1);
});

test('링크 뒤의 조사·문장부호를 떼고 끝 슬래시·http를 맞춰 비교한다', () => {
  const info = { signupUrl: 'https://ticketa.co/e/abc' };
  for (const ok of [
    'https://ticketa.co/e/abc에서 신청하세요',
    '(https://ticketa.co/e/abc).',
    'http://ticketa.co/e/abc/ 로 신청',
    '신청은 https://ticketa.co/e/abc, 마감은 금요일',
  ]) {
    expect(findFactMismatches(ok, info, []), ok).toEqual([]);
  }
  expect(findFactMismatches('https://ticketa.co/e/abd에서', info, [])).toHaveLength(1);
});

test('출처 목록의 링크는 허용한다', () => {
  expect(
    findFactMismatches('원문 https://developers.googleblog.com/x', {}, [
      'https://developers.googleblog.com/x/',
    ]),
  ).toEqual([]);
});

test('운영진 메모 없이 쓴 경험담을 찾는다', () => {
  expect(findUnbackedFirstPerson('직접 써봤는데 빠릅니다', '')).toHaveLength(1);
  expect(findUnbackedFirstPerson('직접 써봤는데 빠릅니다', '준호: 써봤더니 빠름')).toEqual([]);
  expect(findUnbackedFirstPerson('새 API가 나왔습니다', '')).toEqual([]);
});

test('금지 표현을 찾는다', () => {
  expect(findBannedPhrases('혁신적인 도구입니다', DEFAULT_BANNED_PHRASES)).toEqual(['혁신적인']);
});

test('금지 표현은 목록 순서로 한 번씩, 영문은 대소문자 없이 찾는다', () => {
  expect(
    findBannedPhrases('Game Changer! 게임 체인저. 결론적으로 결론적으로', [
      '결론적으로',
      'game changer',
      '게임 체인저',
    ]),
  ).toEqual(['결론적으로', 'game changer', '게임 체인저']);
});

test('제목을 그대로 쓴 대체 텍스트를 찾는다', () => {
  const c = sampleContent();
  c.instagram.slides[0] = { title: 'Builder Day', body: '...', alt: 'Builder Day' };
  expect(findMissingAlt(c)).toHaveLength(1);
});

test('10자 미만 대체 텍스트를 찾고, 샘플 글은 통과한다', () => {
  const c = sampleContent();
  expect(findMissingAlt(c)).toEqual([]);
  c.instagram.slides[1].alt = '행사 안내 카드';
  expect(findMissingAlt(c)).toHaveLength(1);
});

test('allText는 대체 텍스트를 빼고 글을 모두 잇는다', () => {
  const c = sampleContent();
  const text = allText(c);
  for (const s of c.instagram.slides) {
    expect(text).toContain(s.title);
    expect(text).toContain(s.body);
    expect(text).not.toContain(s.alt);
  }
  expect(text).toContain(c.instagram.caption);
  expect(text).toContain(c.threads.text);
});

test('runChecks는 모든 검사 결과를 모은다', () => {
  const c = sampleContent();
  expect(
    runChecks(c, {
      info: {},
      sources: [],
      operatorMemo: '',
      material: '',
      bannedPhrases: DEFAULT_BANNED_PHRASES,
    }),
  ).toEqual([]);
  c.threads.text = '혁신적인 도구를 직접 해봤습니다. 11월 22일 https://evil.example';
  c.instagram.slides[0].alt = '짧음';
  const issues = runChecks(c, {
    info: { date: '2026-11-21' },
    sources: [],
    operatorMemo: '',
    material: '',
    bannedPhrases: DEFAULT_BANNED_PHRASES,
  });
  expect(issues).toHaveLength(5);
});

test('재료와 확정 정보에 있는 날짜(신청 마감 등)는 허용하고, 어디에도 없는 날짜는 찾는다', () => {
  const info = { date: '2026-11-21', program: '19시 시작' };
  const material = '신청 마감은 11월 19일까지';
  const c = sampleContent();
  const ctx = { info, sources: [], operatorMemo: '', material, bannedPhrases: [] };
  c.threads.text = '신청 마감 11월 19일까지, 행사는 11/21(토)';
  expect(runChecks(c, ctx)).toEqual([]);
  c.threads.text = '신청 마감 11월 18일까지';
  expect(runChecks(c, ctx)).toHaveLength(1);
});

test('분수·쪽 번호 같은 M/D는 날짜로 읽지 않는다', () => {
  const info = { date: '2026-11-21' };
  for (const text of ['카드 1/5', '3/4 정도 찼어요', '1/2']) {
    expect(findFactMismatches(text, info, []), text).toEqual([]);
  }
  expect(findFactMismatches('11/22 토요일', info, [])).toHaveLength(1);
});

test('경험을 주장하는 과거형만 찾고, 권유·질문은 넘긴다', () => {
  for (const claim of [
    '직접 써 봤는데 빠릅니다',
    '만들어봤더니 됩니다',
    '돌려 봤습니다',
    '해봤고',
  ]) {
    expect(findUnbackedFirstPerson(claim, ''), claim).toHaveLength(1);
  }
  for (const ok of [
    '이번 주에 직접 해 보세요',
    '다들 해봤나요?',
    '써 봤어요?',
    '같이 만들어 봐요',
  ]) {
    expect(findUnbackedFirstPerson(ok, ''), ok).toEqual([]);
  }
});

test('홑낫표·화살표·말줄임표·줄표로 끝나는 링크와 www 링크도 허용 목록과 비교한다', () => {
  const info = { signupUrl: 'https://ticketa.co/e/abc' };
  for (const ok of [
    '「https://ticketa.co/e/abc」에서',
    'https://ticketa.co/e/abc→신청',
    'https://ticketa.co/e/abc… 서두르세요',
    'https://ticketa.co/e/abc—선착순',
    'www.ticketa.co/e/abc',
    'https://WWW.Ticketa.co/e/abc',
  ]) {
    expect(findFactMismatches(ok, info, []), ok).toEqual([]);
  }
  expect(findFactMismatches('신청은 www.evil.co/x', info, [])).toHaveLength(1);
  expect(findFactMismatches('https://www.evil.co/e/abc', info, [])).toHaveLength(1);
});

test('단어 중간의 www.는 링크로 읽지 않는다', () => {
  expect(findFactMismatches('awww.foo 귀엽다', {}, [])).toEqual([]);
});

test('맨 M/D 뒤에 시각·조사·쉼표·행사 동사가 와도 날짜로 본다', () => {
  const info = { date: '2026-11-21' };
  for (const bad of [
    '11/22 오후 2시',
    '11/22 19:00',
    '11/22는',
    '11/22이',
    '11/22, 엘리스랩',
    '11/22 개최',
  ]) {
    expect(findFactMismatches(bad, info, []), bad).toHaveLength(1);
  }
  for (const ok of ['11/21 오후 2시', '11/21 19:00', '11/21는']) {
    expect(findFactMismatches(ok, info, []), ok).toEqual([]);
  }
});

test('카드 글자 수 제한을 넘으면 문제로 알린다', () => {
  const c = sampleContent();
  expect(findLengthIssues(c)).toEqual([]);
  c.instagram.slides[1].title = '가'.repeat(41);
  c.instagram.slides[2].body = '나'.repeat(181);
  c.instagram.slides[0].body = '가\n\n나\n\n다';
  expect(findLengthIssues(c)).toHaveLength(3);
  expect(findLengthIssues(c)[0]).toContain('카드 1');
  const issues = runChecks(c, {
    info: {},
    sources: [],
    operatorMemo: '',
    material: '',
    bannedPhrases: [],
  });
  expect(issues.filter((i) => i.includes('카드'))).toEqual(
    expect.arrayContaining(findLengthIssues(c)),
  );
});

test('비어 있는 제목·본문·대체 텍스트는 runChecks가 문제로 알린다', () => {
  const c = sampleContent();
  c.instagram.slides[0] = { title: '', body: '', alt: '' };
  const issues = runChecks(c, {
    info: {},
    sources: [],
    operatorMemo: '',
    material: '',
    bannedPhrases: [],
  });
  expect(issues.some((i) => i.includes('카드 1') && i.includes('제목'))).toBe(true);
  expect(issues.some((i) => i.includes('카드 1') && i.includes('본문'))).toBe(true);
  expect(issues.some((i) => i.includes('카드 1') && i.includes('대체 텍스트'))).toBe(true);
});

test('캡션 2200자와 스레드 500자를 넘으면 길이 문제로 알린다', () => {
  const c = sampleContent();
  c.instagram.caption = 'a'.repeat(2201);
  c.threads.text = 'b'.repeat(501);
  const issues = findLengthIssues(c);
  expect(issues).toContain('캡션이 2200자를 넘습니다');
  expect(issues).toContain('스레드 본문이 500자를 넘습니다');
});

const memoCtx = (memo: string) => ({
  info: {},
  sources: [],
  operatorMemo: '',
  material: memo,
  memo,
  bannedPhrases: [],
});
const withText = (text: string) => {
  const c = sampleContent();
  c.threads.text = text;
  return c;
};

test('메모에 없는 전화번호·이메일을 찾고, 메모에 있는 것은 허용한다', () => {
  const memo = '문의: 010-1234-5678, team@gdg.dev';
  expect(runChecks(withText('문의는 010 1234 5678이나 team@gdg.dev로'), memoCtx(memo))).toEqual([]);
  expect(runChecks(withText('연락처 010-9999-0000, me@x.dev'), memoCtx(memo))).toEqual([
    '전화번호 「010-9999-0000」가 메모에 없습니다',
    '이메일 「me@x.dev」가 메모에 없습니다',
  ]);
});

test('메모 글은 확정 날짜가 없어도 메모에 없는 날짜를 찾는다', () => {
  expect(runChecks(withText('12월 3일에 모집합니다'), memoCtx('모집 마감 12월 5일'))).toEqual([
    '날짜 「12월 3일」가 메모에 없습니다',
  ]);
});

test('사진 슬라이드는 제목·본문이 비어도 빈 칸·길이 문제가 없다', () => {
  const c = samplePhotoContent();
  expect(findEmptyFields(c)).toEqual([]);
  expect(findLengthIssues(c)).toEqual([]);
  expect(findMissingAlt(c)).toEqual([]);
});

test('사진 슬라이드의 대체 텍스트가 비면 잡는다', () => {
  const c = samplePhotoContent();
  c.instagram.slides[1].alt = '';
  expect(findMissingAlt(c)).toEqual(['카드 2의 대체 텍스트가 10자보다 짧습니다']);
});

test('재료에 적힌 링크는 근거가 아니고, 허용 링크(후기 앨범 링크)만 글에 써도 된다', () => {
  const ctx = {
    info: {},
    sources: ['https://blog.google/a'],
    operatorMemo: '',
    material: '원문 요약. 자세히는 https://unknown.example.com/x',
    bannedPhrases: [],
  };
  const c = sampleContent();
  c.threads.text = '원문 https://blog.google/a 자세히 https://unknown.example.com/x';
  expect(runChecks(c, ctx).filter((i) => i.includes('링크'))).toHaveLength(1);
  const album = { ...ctx, sources: [], material: '앨범 링크: https://photos.example.com/a' };
  c.threads.text = '사진은 https://photos.example.com/a 에서 볼 수 있어요';
  expect(runChecks(c, album).filter((i) => i.includes('링크'))).toHaveLength(1);
  const allowed = { ...album, allowedUrls: ['https://photos.example.com/a'] };
  expect(runChecks(c, allowed).filter((i) => i.includes('링크'))).toEqual([]);
});

test('설정 금지 표현이 문체 패턴과 겹치면 문체 검사 문구로 한 번만 보인다', () => {
  const c = sampleContent();
  c.threads.text = '결론적으로 혁신적인 도구예요';
  const ctx = { info: {}, sources: [], operatorMemo: '', material: '' };
  expect(runChecks(c, { ...ctx, bannedPhrases: ['결론적으로', '혁신적인'] })).toEqual([
    '금지 표현 「혁신적인」을 썼습니다',
    '상투 표현 「결론적으로」를 썼습니다',
  ]);
});

test('문체 검사의 이모지 한도는 없으면 3이다', () => {
  const c = sampleContent();
  c.instagram.caption = '모임 🎉🎉🎉🎉';
  const ctx = { info: {}, sources: [], operatorMemo: '', material: '', bannedPhrases: [] };
  expect(runChecks(c, ctx)).toEqual(['이모지가 4개입니다(3개까지)']);
  expect(runChecks(c, { ...ctx, maxEmoji: 4 })).toEqual([]);
});

test('쓸 수 없는 카드 틀은 본문으로 바꾸고 검사 결과에 남긴다', () => {
  const c = sampleContent();
  c.instagram.slides[0].layout = 'dday';
  c.instagram.slides[1].layout = 'info';
  const out = fixDisallowedLayouts(c, ['cover', 'body', 'cta']);
  expect(out.content.instagram.slides.map((s) => s.layout)).toEqual(['body', 'body', 'cta']);
  expect(out.issues).toEqual([
    '1번 카드 틀을 본문으로 바꿨습니다',
    '2번 카드 틀을 본문으로 바꿨습니다',
  ]);
  expect(c.instagram.slides[0].layout).toBe('dday');
  expect(fixDisallowedLayouts(sampleContent(), ['cover', 'body', 'cta']).issues).toEqual([]);
});
