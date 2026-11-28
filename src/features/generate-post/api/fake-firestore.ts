/** 테스트 전용 메모리 Firestore. 이 슬라이스가 쓰는 `doc`·`collection`·`runTransaction`만 흉내 낸다. */
export function fakeFirestore(initial: Record<string, Record<string, unknown>> = {}) {
  const store = new Map(Object.entries(initial));
  let seq = 0;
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
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>) =>
      fn({
        get: (r: ReturnType<typeof ref>) => r.get(),
        set: (r: ReturnType<typeof ref>, d: Record<string, unknown>) => r.set(d),
        update: (r: ReturnType<typeof ref>, d: Record<string, unknown>) => r.update(d),
      }),
  };
  return { db, store };
}
