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
}: {
  id: string;
  isDirty: boolean;
  submit?: () => Promise<boolean>;
  reset?: () => void;
}) {
  useSaveMember({ id, isDirty, submit, reset });
  return null;
}

function setup(members: React.ReactNode) {
  return render(
    <SaveGroup>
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

test('does not ask when clean', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  setup(<Member id="a" isDirty={false} />);
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(false);
  const click = new MouseEvent('click', { bubbles: true, cancelable: true });
  screen.getByRole('link', { name: '다른 화면' }).dispatchEvent(click);
  expect(confirm).not.toHaveBeenCalled();
});
