import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  saveSettingsSection: vi.fn(async (_patch: unknown) => {}),
  saveLimits: vi.fn(async (_values: unknown) => {}),
}));
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data:
      key[0] === 'settings'
        ? {
            allowlist: ['a@example.com', 'b@example.com'],
            bannedPhrases: ['예시 표현'],
            newsDomains: [],
            monthlyCapUsd: 100,
            claudeModels: { default: null, byKind: {} },
          }
        : [],
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isPending: true, isError: false, data: undefined }),
  useMutation: ({ mutationFn }: { mutationFn: unknown }) => ({ mutateAsync: mutationFn }),
}));
vi.mock('@/features/auth', () => ({
  useOperator: () => ({ status: 'ok', email: 'a@example.com', getIdToken: async () => 'id' }),
}));
vi.mock('@/entities/settings', async (orig) => ({
  ...(await orig<typeof import('@/entities/settings')>()),
  saveSettingsSection: repo.saveSettingsSection,
  saveLimits: repo.saveLimits,
}));

import { SettingsPage } from './settings-page';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const panelTitles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

test('왼쪽 메뉴로 하위 화면 4개를 오가고 현재 항목을 표시한다', () => {
  render(<SettingsPage section="quality" />);
  const nav = screen.getByRole('navigation', { name: '설정 메뉴' });
  const links = within(nav).getAllByRole('link');
  expect(links.map((l) => l.textContent)).toEqual(['운영진', '글 품질', '자동화', '연결']);
  expect(links.map((l) => l.getAttribute('href'))).toEqual([
    '/settings?section=team',
    '/settings?section=quality',
    '/settings?section=automation',
    '/settings?section=connections',
  ]);
  expect(within(nav).getByRole('link', { name: '글 품질' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  expect(within(nav).getByRole('link', { name: '운영진' })).not.toHaveAttribute('aria-current');
  expect(screen.getByRole('heading', { level: 2, name: '글 품질' })).toBeInTheDocument();
  expect(panelTitles()).toEqual([
    '기본 문체 기준',
    '문체 샘플',
    '금지 표현',
    '소식 출처',
    '입력 제한',
  ]);
});

test('글 품질 맨 위에 기본 문체 기준을 읽기 전용으로 보인다', () => {
  render(<SettingsPage section="quality" />);
  const panel = screen.getByRole('region', { name: '기본 문체 기준' });
  expect(
    within(panel).getByText(
      'AI가 글을 쓰고 검사할 때 따르는 기준입니다. 바꾸려면 개발 담당에게 알려 주세요.',
    ),
  ).toBeInTheDocument();
  expect(within(panel).getByRole('heading', { level: 4, name: '피할 표현' })).toBeInTheDocument();
  expect(within(panel).getAllByRole('listitem').length).toBeGreaterThan(0);
  expect(within(panel).queryByRole('textbox')).not.toBeInTheDocument();
  expect(panel.querySelector('input, textarea, select, [contenteditable]')).toBeNull();
});

test.each([
  ['team', '운영진', ['운영진']],
  ['automation', '자동화', ['Claude 사용량', 'Claude 모델', '자동 일정']],
  ['connections', '연결', ['Meta 연결', 'Google 연결']],
] as const)('%s 하위 화면은 자기 섹션만 보인다', (section, title, panels) => {
  render(<SettingsPage section={section} />);
  expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
  expect(panelTitles()).toEqual(panels);
});

test('기본 하위 화면은 운영진이다', () => {
  render(<SettingsPage />);
  expect(screen.getByRole('heading', { level: 2, name: '운영진' })).toBeInTheDocument();
});

test('금지 표현과 입력 제한을 함께 바꾸면 저장 바의 「저장」 한 번으로 둘 다 저장한다', async () => {
  const user = userEvent.setup();
  render(<SettingsPage section="quality" />);
  expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument();
  const phrases = screen.getByLabelText('금지 표현 목록');
  await user.click(phrases);
  await user.paste('\n새 표현');
  await user.type(screen.getByLabelText('운영진 메모 최대 글자 수'), '3000');
  expect(screen.getAllByRole('button', { name: '저장' })).toHaveLength(1);
  await user.click(screen.getByRole('button', { name: '저장' }));
  expect(repo.saveSettingsSection).toHaveBeenCalledWith({
    bannedPhrases: ['예시 표현', '새 표현'],
  });
  expect(repo.saveLimits).toHaveBeenCalledWith({ memoMaxChars: 3000 });
  expect(await screen.findByText('저장했습니다')).toBeInTheDocument();
});

test('저장하지 않은 변경이 있으면 다른 하위 화면으로 옮길 때 확인한다', async () => {
  const user = userEvent.setup();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(<SettingsPage section="quality" />);
  const nav = screen.getByRole('navigation', { name: '설정 메뉴' });
  // 바꾼 값이 없으면 묻지 않는다.
  const spy = (e: Event) => e.preventDefault();
  document.addEventListener('click', spy);
  await user.click(within(nav).getByRole('link', { name: '자동화' }));
  expect(confirm).not.toHaveBeenCalled();

  await user.type(screen.getByLabelText('운영진 메모 최대 글자 수'), '3000');
  await user.click(within(nav).getByRole('link', { name: '자동화' }));
  document.removeEventListener('click', spy);
  expect(confirm).toHaveBeenCalledWith('저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?');
});
