import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { DomainsForm } from './domains-form';
import { PhrasesForm } from './phrases-form';

afterEach(cleanup);

async function typeAndSave(label: string, text: string) {
  const user = userEvent.setup();
  const box = screen.getByLabelText(label);
  await user.clear(box);
  await user.click(box);
  await user.paste(text);
  await user.click(screen.getByRole('button', { name: '저장' }));
}

test('도메인에 스킴·경로가 있으면 거부한다', async () => {
  const onSave = vi.fn();
  render(<DomainsForm maxItems={100} values={[]} onSave={onSave} />);
  await typeAndSave('소식 출처 도메인', 'blog.google\nhttps://openai.com/news');
  expect(onSave).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('https://openai.com/news');
});

test('올바른 도메인은 저장하고 100개를 넘으면 거부한다', async () => {
  const onSave = vi.fn().mockResolvedValue(undefined);
  const { unmount } = render(<DomainsForm maxItems={100} values={[]} onSave={onSave} />);
  await typeAndSave('소식 출처 도메인', 'blog.google\nai.google.dev');
  expect(onSave).toHaveBeenCalledWith(['blog.google', 'ai.google.dev']);
  unmount();
  const many = Array.from({ length: 101 }, (_, i) => `d${i}.example.com`).join('\n');
  const onSave2 = vi.fn();
  render(<DomainsForm maxItems={100} values={[]} onSave={onSave2} />);
  await typeAndSave('소식 출처 도메인', many);
  expect(onSave2).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('100개');
});

test('금지 표현은 200개, 항목당 100자까지다', async () => {
  const onSave = vi.fn();
  render(<PhrasesForm maxItems={200} values={[]} onSave={onSave} />);
  await typeAndSave('금지 표현 목록', '가'.repeat(101));
  expect(onSave).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('100자');
});

test('비워 두면 기본 목록을 쓴다고 안내한다', () => {
  render(<PhrasesForm maxItems={200} values={[]} onSave={vi.fn()} />);
  expect(screen.getByText(/비워 두면 기본 목록을 씁니다/)).toBeInTheDocument();
  cleanup();
  render(<DomainsForm maxItems={100} values={[]} onSave={vi.fn()} />);
  expect(screen.getByText(/비워 두면 기본 도메인을 씁니다/)).toBeInTheDocument();
});
