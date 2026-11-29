'use client';

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Button } from '@/shared/ui/button';

export type SaveMember = {
  id: string;
  isDirty: boolean;
  /** 검사나 저장에 실패하면 `false`. */
  submit: () => Promise<boolean>;
  reset: () => void;
  /** 저장 전에 검사만 한다. 바뀐 구성원이 모두 통과해야 아무 구성원이든 저장한다. */
  validate?: () => Promise<boolean>;
  /** 검사에 실패한 첫 필드로 포커스한다. 그룹의 `onInvalid`(예: 탭 전환) 다음에 부른다. */
  focusInvalid?: () => void;
};

type Result = 'idle' | 'saved' | 'invalid' | 'error';

type Ctx = {
  register: (member: SaveMember) => void;
  unregister: (id: string) => void;
  save: () => Promise<void>;
  revert: () => void;
  setNotice: (text: string) => void;
  anyDirty: boolean;
  saving: boolean;
  result: Result;
  notice: string;
};

const SaveContext = createContext<Ctx | null>(null);

const LEAVE_MESSAGE = '저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?';
const SAVED_VISIBLE_MS = 5000;

function useCtx(): Ctx {
  const ctx = useContext(SaveContext);
  if (!ctx) throw new Error('SaveGroup 안에서만 쓸 수 있다');
  return ctx;
}

/** 한 화면의 여러 폼을 묶어 하나의 저장 바로 저장·되돌린다. */
export function SaveGroup({
  children,
  onInvalid,
}: {
  children: ReactNode;
  /** 검사에 실패한 첫 구성원의 `id`. 숨은 구역을 보이게 할 때 쓴다(포커스 전에 동기로 그려야 한다). */
  onInvalid?: (id: string) => void;
}) {
  const members = useRef(new Map<string, SaveMember>());
  const [anyDirty, setAnyDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<Result>('idle');
  const [notice, setNotice] = useState('');

  const sync = useCallback(() => {
    setAnyDirty([...members.current.values()].some((m) => m.isDirty));
  }, []);
  const register = useCallback(
    (member: SaveMember) => {
      members.current.set(member.id, member);
      sync();
    },
    [sync],
  );
  const unregister = useCallback(
    (id: string) => {
      members.current.delete(id);
      sync();
    },
    [sync],
  );

  const onInvalidRef = useRef(onInvalid);
  useEffect(() => {
    onInvalidRef.current = onInvalid;
  });

  const save = useCallback(async () => {
    setSaving(true);
    setNotice('');
    let next: Result = 'saved';
    try {
      const dirty = [...members.current.values()].filter((x) => x.isDirty);
      // 모두 먼저 검사한다. 하나라도 실패하면 아무것도 저장하지 않는다.
      const valid = await Promise.all(dirty.map((m) => (m.validate ? m.validate() : true)));
      const invalid = dirty.find((_, i) => !valid[i]);
      if (invalid) {
        next = 'invalid';
        onInvalidRef.current?.(invalid.id);
        invalid.focusInvalid?.();
      } else {
        for (const m of dirty) {
          if (!(await m.submit())) {
            next = 'error';
            break;
          }
        }
      }
    } catch {
      next = 'error';
    }
    setSaving(false);
    setResult(next);
  }, []);

  const revert = useCallback(() => {
    for (const m of members.current.values()) if (m.isDirty) m.reset();
    setResult('idle');
  }, []);

  // 다시 수정하기 시작하면 이전 결과 문구를 지운다.
  useEffect(() => {
    if (anyDirty) setResult((r) => (r === 'saved' ? 'idle' : r));
  }, [anyDirty]);

  useEffect(() => {
    if (result !== 'saved') return;
    const t = setTimeout(() => setResult('idle'), SAVED_VISIBLE_MS);
    return () => clearTimeout(t);
  }, [result]);

  // 떠나기 전에 확인한다.
  useEffect(() => {
    if (!anyDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || (a.target && a.target !== '_self')) return;
      const url = new URL(a.href, window.location.href);
      // 주소가 같으면(해시만 다른 링크 포함) 화면을 떠나지 않는다. 검색어(`?section=`)가 다르면 하위 화면을 옮긴다.
      if (
        url.origin !== window.location.origin ||
        (url.pathname === window.location.pathname && url.search === window.location.search)
      ) {
        return;
      }
      if (!window.confirm(LEAVE_MESSAGE)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('click', onClick, true);
    };
  }, [anyDirty]);

  const value = useMemo(
    () => ({ register, unregister, save, revert, setNotice, anyDirty, saving, result, notice }),
    [register, unregister, save, revert, anyDirty, saving, result, notice],
  );
  return <SaveContext.Provider value={value}>{children}</SaveContext.Provider>;
}

/** 폼을 저장 그룹에 등록한다. 렌더마다 최신 값을 넘기고 언마운트 때 해제한다. */
export function useSaveMember(member: SaveMember): void {
  const { register, unregister } = useCtx();
  useEffect(() => {
    register(member);
  });
  const { id } = member;
  useEffect(() => () => unregister(id), [id, unregister]);
}

/** 저장 결과 안내(예: 재확인 건수)를 바 문구로 넘긴다. */
export function useSaveStatus(): { setNotice: (text: string) => void } {
  const { setNotice } = useCtx();
  return useMemo(() => ({ setNotice }), [setNotice]);
}

export function SaveBar() {
  const { anyDirty, saving, result, notice, save, revert } = useCtx();
  const visible = anyDirty || result !== 'idle';

  useEffect(() => {
    if (!visible) return;
    const el = document.documentElement;
    el.style.scrollPaddingBottom = '64px';
    return () => {
      el.style.scrollPaddingBottom = '';
    };
  }, [visible]);

  if (!visible) return null;
  return (
    <div className="sticky bottom-0 z-40 flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 border-t border-line bg-sheet px-4 py-2 shadow-[0_-4px_12px_rgba(24,24,27,0.06)] sm:px-10">
      <div className="min-w-0 flex-1 text-[15px] leading-6 text-ink">
        {anyDirty && <p>저장하지 않은 변경이 있습니다</p>}
        {/* 상태 영역은 미리 있어야 바뀐 글자를 화면 낭독기가 읽는다. */}
        <p role="status" className="text-muted empty:hidden">
          {result === 'saved' ? notice || '저장했습니다' : ''}
        </p>
        {result === 'invalid' && (
          <p role="alert" className="text-error">
            입력한 값을 확인해 주세요.
          </p>
        )}
        {result === 'error' && (
          <p role="alert" className="text-error">
            저장하지 못했습니다. 다시 시도해 주세요.
          </p>
        )}
      </div>
      {anyDirty && (
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="max-sm:h-11"
            disabled={saving}
            onClick={revert}
          >
            되돌리기
          </Button>
          <Button type="button" className="max-sm:h-11" disabled={saving} onClick={save}>
            저장
          </Button>
        </div>
      )}
    </div>
  );
}
