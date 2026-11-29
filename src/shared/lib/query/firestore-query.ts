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
  // 첫 요청보다 먼저 오거나 데이터 뒤에 온 오류도 버리지 않는다. 버리면 화면이 「불러오는 중」에 멈춘다.
  const failure = useRef<Error | null>(null);
  const subscribeRef = useRef(subscribe);
  subscribeRef.current = subscribe;

  // key 배열은 렌더마다 새로 만들어지므로 keyHash로 비교한다.
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyHash가 key를 대신한다
  useEffect(() => {
    const unsubscribe = subscribeRef.current(
      (data) => {
        failure.current = null;
        client.setQueryData(key, data);
        first.current?.resolve(data);
        first.current = null;
      },
      (error) => {
        failure.current = error;
        if (first.current) {
          first.current.reject(error);
          first.current = null;
        } else {
          // 기다리는 요청이 없으면 다시 요청해 queryFn이 저장한 오류로 실패하게 한다.
          void client.refetchQueries({ queryKey: key, exact: true });
        }
      },
    );
    return unsubscribe;
  }, [client, keyHash]);

  return useQuery<T>({
    queryKey: key,
    queryFn: () =>
      failure.current
        ? Promise.reject(failure.current)
        : new Promise<T>((resolve, reject) => {
            first.current = { resolve, reject };
          }),
    staleTime: Number.POSITIVE_INFINITY,
  });
}
