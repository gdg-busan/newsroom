import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { sampleContent, samplePhotoContent } from '@/entities/post';
import { PostEditor } from './post-editor';

afterEach(cleanup);

// jsdom에는 Radix Select가 쓰는 scrollIntoView·포인터 캡처가 없다.
Element.prototype.scrollIntoView = () => undefined;
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => undefined;

const changed = () => {
  const c = sampleContent();
  c.instagram.caption = '다른 사람이 고친 캡션';
  return c;
};

test('고치지 않았으면 새 updatedAt의 내용으로 입력을 다시 채운다', () => {
  const { rerender } = render(
    <PostEditor kind="news" content={sampleContent()} updatedAt="t1" onSave={vi.fn()} />,
  );
  rerender(<PostEditor kind="news" content={changed()} updatedAt="t2" onSave={vi.fn()} />);
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('다른 사람이 고친 캡션');
});

test('고치던 중이면 덮어쓰지 않고 알린 뒤 「최신 내용 불러오기」로 바꾼다', async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <PostEditor kind="news" content={sampleContent()} updatedAt="t1" onSave={vi.fn()} />,
  );
  await user.type(screen.getByLabelText('인스타그램 캡션'), ' 내가 쓰는 중');
  rerender(<PostEditor kind="news" content={changed()} updatedAt="t2" onSave={vi.fn()} />);
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('캡션 내가 쓰는 중');
  expect(screen.getByRole('status')).toHaveTextContent('다른 사람이 이 글을 고쳤습니다');
  await user.click(screen.getByRole('button', { name: '최신 내용 불러오기' }));
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('다른 사람이 고친 캡션');
});

test('사진 카드는 제목·본문 없이 대체 텍스트만 고치고, 저장해도 사진은 그대로다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  const content = samplePhotoContent();
  render(<PostEditor kind="news" content={content} updatedAt="t1" onSave={onSave} />);
  expect(screen.getByLabelText('카드 1 제목')).toBeInTheDocument();
  expect(screen.queryByLabelText('카드 2 제목')).toBeNull();
  expect(screen.queryByLabelText('카드 2 본문')).toBeNull();
  expect(screen.getByRole('group', { name: '카드 2 사진 카드' })).toBeInTheDocument();
  const alt = screen.getByLabelText('카드 2 대체 텍스트');
  await user.clear(alt);
  await user.type(alt, '무대에서 발표하는 사람을 찍은 사진');
  await user.click(screen.getByRole('button', { name: '수정 저장' }));
  const saved = onSave.mock.calls[0][0];
  expect(saved.instagram.slides[1]).toEqual({
    ...content.instagram.slides[1],
    alt: '무대에서 발표하는 사람을 찍은 사진',
  });
});

test('renderSlidePreview를 주면 카드마다 미리보기를 그 카드 편집 칸과 같은 묶음에 둔다', () => {
  render(
    <PostEditor
      kind="news"
      content={sampleContent()}
      updatedAt="t1"
      onSave={vi.fn()}
      renderSlidePreview={(i) => <p>미리보기 {i + 1}</p>}
    />,
  );
  const card = screen.getByRole('group', { name: '카드 1' });
  expect(within(card).getByText('미리보기 1')).toBeInTheDocument();
  expect(within(card).getByLabelText('카드 1 제목')).toBeInTheDocument();
  expect(
    within(screen.getByRole('group', { name: '카드 2' })).getByText('미리보기 2'),
  ).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2, name: '카드' })).toBeInTheDocument();
  expect(screen.getByText('3장')).toBeInTheDocument();
});

test('카드 틀은 글 종류가 허용하는 것만 고르고, 고치면 저장 내용에 layout이 든다', async () => {
  const user = userEvent.setup();
  const onSave = vi.fn().mockResolvedValue(undefined);
  render(
    <PostEditor
      kind="event"
      stage="recruitOpen"
      content={sampleContent()}
      updatedAt="t1"
      onSave={onSave}
    />,
  );
  const trigger = screen.getByRole('combobox', { name: '2번 카드 틀 본문' });
  await user.click(trigger);
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
    '표지',
    '본문',
    '행사 정보',
    '신청 안내',
  ]);
  await user.click(screen.getByRole('option', { name: '행사 정보' }));
  expect(screen.getByRole('combobox', { name: '2번 카드 틀 행사 정보' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '수정 저장' }));
  expect(onSave.mock.calls[0][0].instagram.slides[1].layout).toBe('info');
});

test('사진 카드와 사진 글의 표지·마무리 카드에는 카드 틀을 보이지 않는다', () => {
  render(
    <PostEditor
      kind="event"
      stage="review"
      content={samplePhotoContent()}
      updatedAt="t1"
      onSave={vi.fn()}
    />,
  );
  expect(screen.queryByRole('combobox')).toBeNull();
});

test('지금 틀이 글 종류가 허용하는 틀 밖이어도 선택지에 남는다', async () => {
  const user = userEvent.setup();
  const content = sampleContent();
  content.instagram.slides[0].layout = 'dday';
  render(
    <PostEditor
      kind="event"
      stage="recruitOpen"
      content={content}
      updatedAt="t1"
      onSave={vi.fn()}
    />,
  );
  const card = screen.getByRole('group', { name: '카드 1' });
  expect(within(card).getByText('카드 틀')).toBeInTheDocument();
  await user.click(within(card).getByRole('combobox', { name: '1번 카드 틀 D-Day' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
    '표지',
    '본문',
    '행사 정보',
    '신청 안내',
    'D-Day',
  ]);
});

test('사진이 없는 글은 카드 라우트처럼 사진 글로 보지 않는다', () => {
  // 사진 참조 없이 표지만 photoCover인 글: 라우트(hasPhotoSlides)는 마지막 카드를 「신청 안내」로 그린다.
  const content = sampleContent();
  content.instagram.slides[0].layout = 'photoCover';
  delete content.instagram.slides[2].layout;
  render(<PostEditor kind="news" content={content} updatedAt="t1" onSave={vi.fn()} />);
  expect(screen.getByRole('combobox', { name: '3번 카드 틀 신청 안내' })).toBeInTheDocument();
});
