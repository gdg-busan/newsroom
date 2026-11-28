import {
  type QueryKey,
  type UseQueryResult,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

type Subscribe<T> = (onData: (data: T) => void, onError: (e: Error) => void) => () => void;

/**
 * Firestore 실시간 구독을 TanStack Query 캐시에 싣는다.
 * `queryFn`은 첫 데이터가 올 때까지 기다리고, 이후 갱신은 `setQueryData`로 넣는다.
 */
export function useFirestoreQuery<T>(key: QueryKey, subscribe: Subscribe<T>): UseQueryResult<T> {
  const client = useQueryClient();
  const keyHash = JSON.stringify(key);
  const first = useRef<{ resolve: (v: T) => void; reject: (e: Error) => void } | null>(null);
  const subscribeRef = useRef(subscribe);
  subscribeRef.current = subscribe;

  // key 배열은 렌더마다 새로 만들어지므로 keyHash로 비교한다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyHash가 key를 대신한다
  useEffect(() => {
    const unsubscribe = subscribeRef.current(
      (data) => {
        client.setQueryData(key, data);
        first.current?.resolve(data);
        first.current = null;
      },
      (error) => {
        first.current?.reject(error);
        first.current = null;
      },
    );
    return unsubscribe;
  }, [client, keyHash]);

  return useQuery<T>({
    queryKey: key,
    queryFn: () =>
      new Promise<T>((resolve, reject) => {
        first.current = { resolve, reject };
      }),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
