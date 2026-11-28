import { useSyncExternalStore } from 'react';

/** Tailwind `sm`(40rem) 미만. `matchMedia`가 없는 환경(jsdom, 서버)에서는 넓은 화면으로 본다. */
const QUERY = '(max-width: 39.999rem)';

export function useNarrowScreen(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia?.(QUERY);
      mq?.addEventListener('change', notify);
      return () => mq?.removeEventListener('change', notify);
    },
    () => window.matchMedia?.(QUERY).matches ?? false,
    () => false,
  );
}
