import type { Survey } from './schema';

/** 테스트용 설문. 열 4개(전반 점수·운영 점수·재참여 선택·좋았던 점)와 응답 4건, 모두 가짜 값이다. */
export function makeSurvey(overrides: Partial<Survey> = {}): Survey {
  return {
    eventId: 'e1',
    sheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-id/edit',
    sheetTitle: '가짜 응답 시트',
    importedAt: '2026-11-29T10:00:00+09:00',
    importedBy: 'tester',
    responseCount: 4,
    columns: [
      { header: '전반 만족도', kind: 'scale', category: 'overall' },
      { header: '운영 만족도 [다과]', kind: 'scale', category: 'ops', opsLabel: '다과' },
      {
        header: '다시 참여하시겠어요?',
        kind: 'choice',
        category: 'revisit',
        positiveValues: ['예'],
      },
      { header: '좋았던 점', kind: 'text', category: 'good' },
    ],
    responses: [
      { '0': 5, '1': 4, '2': '예', '3': '발표가 좋았습니다' },
      { '0': 5, '1': 5, '2': '예' },
      { '0': 4, '1': 3, '2': '아니오', '3': '간식이 맛있었습니다' },
      { '0': 3, '2': '예' },
    ],
    truncated: false,
    themes: null,
    themesAt: null,
    ...overrides,
  };
}
