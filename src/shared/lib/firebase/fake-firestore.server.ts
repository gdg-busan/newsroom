/**
 * 테스트 전용 메모리 Firestore. 서버 모듈 테스트가 쓰는 `doc`·`collection`·`collectionGroup`·`batch`·`runTransaction`만 흉내 낸다.
 * 트랜잭션은 하나씩 차례로 돌린다(실제 Firestore가 겹친 트랜잭션을 다시 돌려 얻는 결과와 같다).
 */
export function fakeFirestore(initial: Record<string, Record<string, unknown>> = {}) {
  const store = new Map(Object.entries(initial));
  let seq = 0;
  let queue: Promise<unknown> = Promise.resolve();
  const ref = (path: string) => ({
    id: path.split('/').pop() as string,
    get: async () => ({
      exists: store.has(path),
      id: path.split('/').pop() as string,
      data: () => store.get(path),
    }),
    set: async (d: Record<string, unknown>) => void store.set(path, d),
    update: async (d: Record<string, unknown>) =>
      void store.set(path, { ...store.get(path), ...d }),
    delete: async () => void store.delete(path),
  });
  const db = {
    doc: ref,
    collection: (name: string) => ({
      doc: (id = `auto${++seq}`) => ref(`${name}/${id}`),
      get: async () => ({
        docs: [...store.entries()]
          .filter(([p]) => p.startsWith(`${name}/`) && !p.slice(name.length + 1).includes('/'))
          .map(([p, d]) => ({ id: p.split('/').pop() as string, data: () => d })),
      }),
    }),
    /** 바로 위 컬렉션 이름이 `name`인 문서들. 스냅숏의 `ref.path`로 경로를 읽는다. */
    collectionGroup: (name: string) => ({
      get: async () => ({
        docs: [...store.entries()]
          .filter(([p]) => {
            const parts = p.split('/');
            return parts.length % 2 === 0 && parts.at(-2) === name;
          })
          .map(([p, d]) => ({ id: p.split('/').pop() as string, ref: { path: p }, data: () => d })),
      }),
    }),
    batch: () => {
      const ops: (() => Promise<void>)[] = [];
      return {
        delete: (r: ReturnType<typeof ref>) => void ops.push(r.delete),
        update: (r: ReturnType<typeof ref>, d: Record<string, unknown>) =>
          void ops.push(() => r.update(d)),
        commit: async () => {
          for (const op of ops) await op();
        },
      };
    },
    runTransaction: <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const run = queue.then(() =>
        fn({
          get: (r: ReturnType<typeof ref>) => r.get(),
          set: (r: ReturnType<typeof ref>, d: Record<string, unknown>) => r.set(d),
          update: (r: ReturnType<typeof ref>, d: Record<string, unknown>) => r.update(d),
        }),
      );
      queue = run.catch(() => {});
      return run;
    },
  };
  return { db, store };
}
