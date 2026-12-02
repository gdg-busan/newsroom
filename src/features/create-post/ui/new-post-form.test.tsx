import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost } from '@/entities/post';
import { NewPostForm } from './new-post-form';

// jsdom에는 Radix Select가 쓰는 scrollIntoView·포인터 캡처가 없다.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => undefined;
});
afterEach(cleanup);

async function choose(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(screen.getByLabelText(label));
  await user.click(screen.getByRole('option', { name: option }));
}

const setup = (props: Partial<Parameters<typeof NewPostForm>[0]> = {}) => {
  const onSubmit = vi.fn();
  render(
    <NewPostForm
      events={[]}
      posts={[]}
      memoMaxChars={200}
      instructionMaxChars={100}
      pending={false}
      onSubmit={onSubmit}
      {...props}
    />,
  );
  return { onSubmit, user: userEvent.setup() };
};

test('행사 없이 공지를 메모·추가 지시·희망 시각(서울)으로 요청한다', async () => {
  const { onSubmit, user } = setup();
  await user.click(screen.getByRole('radio', { name: /공지/ }));
  await user.type(screen.getByLabelText('사실 메모'), '12월 모임 장소 변경');
  await user.type(screen.getByLabelText('추가 지시 (선택)'), '짧게');
  await user.type(screen.getByLabelText('희망 게시 시각 (선택)'), '2026-12-04T19:30');
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).toHaveBeenCalledWith({
    kind: 'notice',
    memo: '12월 모임 장소 변경',
    instruction: '짧게',
    desiredAt: '2026-12-04T19:30:00+09:00',
  });
});

test('메모가 설정 한도를 넘으면 요청하지 않고 입력칸에 오류를 연결한다', async () => {
  const { onSubmit, user } = setup();
  const memo = screen.getByLabelText('사실 메모');
  await user.click(memo);
  await user.paste('가'.repeat(201));
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(memo).toHaveAttribute('aria-invalid', 'true');
  expect(memo).toHaveAccessibleDescription(/메모는 200자 이하로 써 주세요/);
});

test('기술 소식은 메모 없이 요청한다', async () => {
  const { onSubmit, user } = setup();
  await user.click(screen.getByRole('radio', { name: /기술 소식/ }));
  expect(screen.queryByLabelText('사실 메모')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).toHaveBeenCalledWith({ kind: 'news' });
});

test('기술 소식은 「주제 (선택)」을 함께 요청하고, 다른 종류에는 주제 칸이 없다', async () => {
  const { onSubmit, user } = setup();
  expect(screen.queryByLabelText('주제 (선택)')).toBeNull();
  await user.click(screen.getByRole('radio', { name: /기술 소식/ }));
  const topic = screen.getByLabelText('주제 (선택)');
  expect(topic).toHaveAttribute('placeholder', '예: 피클앱 내 미니앱 만들기');
  await user.type(topic, ' 피클앱 내 미니앱 만들기 ');
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).toHaveBeenCalledWith({ kind: 'news', topic: '피클앱 내 미니앱 만들기' });
});

test('주제가 200자를 넘으면 요청하지 않고 입력칸에 오류를 연결한다', async () => {
  const { onSubmit, user } = setup();
  await user.click(screen.getByRole('radio', { name: /기술 소식/ }));
  const topic = screen.getByLabelText('주제 (선택)');
  await user.click(topic);
  await user.paste('가'.repeat(201));
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).not.toHaveBeenCalled();
  expect(topic).toHaveAttribute('aria-invalid', 'true');
  expect(topic).toHaveAccessibleDescription(/주제는 200자 이하로 써 주세요/);
});

test('주제 길이는 앞뒤 공백을 빼고 센다(서버와 같다)', async () => {
  const { onSubmit, user } = setup();
  await user.click(screen.getByRole('radio', { name: /기술 소식/ }));
  await user.click(screen.getByLabelText('주제 (선택)'));
  await user.paste(` ${'가'.repeat(200)} `);
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).toHaveBeenCalledWith({ kind: 'news', topic: '가'.repeat(200) });
});

test('행사 글은 그 단계 글이 이미 있으면 새로 요청하지 않고 그 글로 안내한다', async () => {
  const { onSubmit, user } = setup({
    events: [makeEvent()],
    posts: [makePost({ id: 'e1__recruitOpen' })],
  });
  await user.click(screen.getByRole('radio', { name: /행사 글/ }));
  await choose(user, '행사', makeEvent().title);
  expect(screen.getByRole('link', { name: '글 보기' })).toHaveAttribute(
    'href',
    '/posts/e1__recruitOpen',
  );
  await choose(user, '단계', '회고');
  await user.click(screen.getByRole('button', { name: 'AI로 쓰기' }));
  expect(onSubmit).toHaveBeenCalledWith({ eventId: 'e1', stage: 'review', onlyIfMissing: true });
});
