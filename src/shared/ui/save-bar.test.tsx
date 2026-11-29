import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { SaveBar, SaveGroup, useSaveMember } from './save-bar';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Member({
  id,
  isDirty,
  submit = async () => true,
  reset = () => {},
  validate,
  focusInvalid,
}: {
  id: string;
  isDirty: boolean;
  submit?: () => Promise<boolean>;
  reset?: () => void;
  validate?: () => Promise<boolean>;
  focusInvalid?: () => void;
}) {
  useSaveMember({ id, isDirty, submit, reset, validate, focusInvalid });
  return null;
}

function setup(members: React.ReactNode, onInvalid?: (id: string) => void) {
  return render(
    <SaveGroup onInvalid={onInvalid}>
      {members}
      <a href="/other">다른 화면</a>
      <SaveBar />
    </SaveGroup>,
  );
}

test('hides bar when no member is dirty', () => {
  setup(<Member id="a" isDirty={false} />);
  expect(screen.queryByRole('button', { name: '저장' })).not.toBeInTheDocument();
  expect(screen.queryByText('저장하지 않은 변경이 있습니다')).not.toBeInTheDocument();
});

test('shows bar and saves only dirty members in order', async () => {
  const calls: string[] = [];
  const mk = (id: string) => async () => {
    calls.push(id);
    return true;
  };
  setup(
    <>
      <Member id="a" isDirty submit={mk('a')} />
      <Member id="b" isDirty={false} submit={mk('b')} />
      <Member id="c" isDirty submit={mk('c')} />
    </>,
  );
  expect(screen.getByText('저장하지 않은 변경이 있습니다')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(calls).toEqual(['a', 'c']);
  expect(await screen.findByRole('status')).toHaveTextContent('저장했습니다');
});

test('stops at first failed submit', async () => {
  const c = vi.fn(async () => true);
  setup(
    <>
      <Member id="a" isDirty submit={async () => false} />
      <Member id="c" isDirty submit={c} />
    </>,
  );
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(c).not.toHaveBeenCalled();
  expect(screen.queryByText('저장했습니다')).not.toBeInTheDocument();
});

test('validates every dirty member first and saves none when one fails', async () => {
  const order: string[] = [];
  const a = vi.fn(async () => true);
  const c = vi.fn(async () => true);
  const onInvalid = vi.fn((id: string) => order.push(`tab:${id}`));
  const focus = vi.fn(() => order.push('focus:c'));
  setup(
    <>
      <Member id="a" isDirty submit={a} validate={async () => true} />
      <Member id="c" isDirty submit={c} validate={async () => false} focusInvalid={focus} />
    </>,
    onInvalid,
  );
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(a).not.toHaveBeenCalled();
  expect(c).not.toHaveBeenCalled();
  expect(await screen.findByRole('alert')).toHaveTextContent('입력한 값을 확인해 주세요.');
  expect(order).toEqual(['tab:c', 'focus:c']);
});

test('keeps one status region mounted so the saved message is announced', async () => {
  setup(<Member id="a" isDirty />);
  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('');
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(status).toHaveTextContent('저장했습니다');
  expect(screen.getByRole('status')).toBe(status);
});

test('shows alert when submit throws', async () => {
  setup(
    <Member
      id="a"
      isDirty
      submit={async () => {
        throw new Error('x');
      }}
    />,
  );
  await userEvent.click(screen.getByRole('button', { name: '저장' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(
    '저장하지 못했습니다. 다시 시도해 주세요.',
  );
});

test('revert calls reset on dirty members', async () => {
  const a = vi.fn();
  const b = vi.fn();
  setup(
    <>
      <Member id="a" isDirty reset={a} />
      <Member id="b" isDirty={false} reset={b} />
    </>,
  );
  await userEvent.click(screen.getByRole('button', { name: '되돌리기' }));
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).not.toHaveBeenCalled();
});

test('asks before leaving when dirty', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  setup(<Member id="a" isDirty />);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);

  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  screen.getByRole('link', { name: '다른 화면' }).dispatchEvent(click);
  expect(confirm).toHaveBeenCalledWith('저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?');
  expect(click.defaultPrevented).toBe(true);
});

// 저장 바의 캡처 리스너 뒤에 붙어 막았는지 기록하고, jsdom이 실제로 이동하지 않게 기본 동작을 취소한다.
function clickLink(el: Element, init: MouseEventInit = {}) {
  let prevented = false;
  const spy = (e: Event) => {
    prevented = e.defaultPrevented;
    e.preventDefault();
  };
  document.addEventListener('click', spy, true);
  el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
  document.removeEventListener('click', spy, true);
  return prevented;
}

test('does not ask when clean', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  setup(<Member id="a" isDirty={false} />);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(false);
  expect(clickLink(screen.getByRole('link', { name: '다른 화면' }))).toBe(false);
  expect(confirm).not.toHaveBeenCalled();
});

test('does not ask for links that stay on the page or open elsewhere', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(
    <SaveGroup>
      <Member id="a" isDirty />
      <a href="#section">같은 화면</a>
      <a href={window.location.pathname}>같은 경로</a>
      <a href="/other" target="_blank" rel="noopener">
        새 창
      </a>
      <a href="https://example.com/other">다른 출처</a>
      <a href="/other">수정키</a>
    </SaveGroup>,
  );
  for (const name of ['같은 화면', '같은 경로', '새 창', '다른 출처']) {
    expect(clickLink(screen.getByRole('link', { name }))).toBe(false);
  }
  const link = screen.getByRole('link', { name: '수정키' });
  for (const key of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
    expect(clickLink(link, { [key]: true })).toBe(false);
  }
  expect(confirm).not.toHaveBeenCalled();
});

test('lets navigation proceed when the user confirms leaving', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  setup(<Member id="a" isDirty />);
  expect(clickLink(screen.getByRole('link', { name: '다른 화면' }))).toBe(false);
  expect(confirm).toHaveBeenCalledTimes(1);
});

test('asks before a link to the same path with a different query', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  render(
    <SaveGroup>
      <Member id="a" isDirty />
      <a href={`${window.location.pathname}?section=b`}>다른 하위 화면</a>
    </SaveGroup>,
  );
  expect(clickLink(screen.getByRole('link', { name: '다른 하위 화면' }))).toBe(true);
  expect(confirm).toHaveBeenCalledWith('저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?');
});
