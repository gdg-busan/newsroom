import { expect, test } from 'vitest';
import { parseEventPage, parseTicketaUrl } from './parse-event-page';

const URL_X = 'https://ticketa.co/event/x';
const ld = (o: unknown) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

test('티켓타코 주소에서 행사 id를 뽑고 다른 호스트는 거부한다', () => {
  expect(parseTicketaUrl('https://ticketa.co/e/fb7a0c8t/l/OxQY10CO')).toEqual({
    eventId: 'fb7a0c8t',
    canonicalUrl: 'https://ticketa.co/event/fb7a0c8t',
  });
  expect(parseTicketaUrl('https://ticketa.co/event/qenoc6he')).toEqual({
    eventId: 'qenoc6he',
    canonicalUrl: 'https://ticketa.co/event/qenoc6he',
  });
  expect(parseTicketaUrl('https://evil.example/event/x')).toBeNull();
  expect(parseTicketaUrl('http://169.254.169.254/')).toBeNull();
  expect(parseTicketaUrl('http://ticketa.co/event/x')).toBeNull();
  expect(parseTicketaUrl('https://ticketa.co.evil.example/event/x')).toBeNull();
  expect(parseTicketaUrl('https://ticketa.co/event/' + 'a'.repeat(65))).toBeNull();
  expect(parseTicketaUrl('not a url')).toBeNull();
});

test('JSON-LD가 있으면 일시와 장소를 서울 기준으로 채운다', () => {
  const html = ld({
    '@type': 'Event',
    name: '예시 행사',
    startDate: '2026-08-22T14:00:00+09:00',
    location: { name: '예시홀' },
  });
  expect(parseEventPage(html, URL_X)).toEqual({
    name: '예시 행사',
    date: '2026-08-22',
    startTime: '14:00',
    venue: '예시홀',
    signupUrl: URL_X,
  });
});

test('UTC로 적힌 시각도 서울 기준으로 바꾼다', () => {
  const html = ld({ '@type': 'Event', name: 'n', startDate: '2026-08-22T20:00:00Z' });
  expect(parseEventPage(html, URL_X)).toMatchObject({ date: '2026-08-23', startTime: '05:00' });
});

test('여러 JSON-LD 블록과 @graph에서 Event를 찾고 깨진 블록은 무시한다', () => {
  const html = `<script type="application/ld+json">{broken</script>${ld({ '@type': 'Organization' })}${ld({ '@graph': [{ '@type': ['Thing', 'Event'], name: '그래프 행사' }] })}`;
  expect(parseEventPage(html, URL_X)).toEqual({ name: '그래프 행사', signupUrl: URL_X });
});

test('JSON-LD가 없으면 og:title과 신청 링크만 채운다', () => {
  const html = '<meta property="og:title" content="예시 행사 | 티켓타코">';
  expect(parseEventPage(html, URL_X)).toEqual({ name: '예시 행사', signupUrl: URL_X });
});
