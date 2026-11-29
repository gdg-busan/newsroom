'use client';

import { useMutation, useQuery } from '@tanstack/react-query';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  addToAllowlist,
  removeFromAllowlist,
  saveAutoSchedule,
  saveClaudeModels,
  saveLimits,
  saveSettingsSection,
  subscribeSettings,
} from '@/entities/settings';
import { addStyleSample, deleteStyleSample, subscribeStyleSamples } from '@/entities/style-sample';
import {
  type ModelInfo,
  monthSpentUsd,
  type UsageKind,
  type UsageLog,
  usageLogFromDoc,
} from '@/shared/lib/claude';
import { seoulMonthKey } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';
import { useFirestoreQuery } from '@/shared/lib/query';

export const useSettings = () => useFirestoreQuery(['settings'], subscribeSettings);
export const useStyleSamples = () => useFirestoreQuery(['styleSamples'], subscribeStyleSamples);

/** 이번 달(서울) 사용 로그. 로그는 서버만 쓰고 `monthKey`를 함께 저장한다. */
export function useMonthUsage(now: Date = new Date()) {
  const monthKey = seoulMonthKey(now.toISOString());
  return useFirestoreQuery<UsageLog[]>(['usageLogs', monthKey], (onData, onError) =>
    onSnapshot(
      query(collection(getDb(), 'usageLogs'), where('monthKey', '==', monthKey)),
      (snap) => onData(snap.docs.map((d) => usageLogFromDoc(d.id, d.data()))),
      onError,
    ),
  );
}

const EMPTY_BY_KIND: Record<UsageKind, number> = {
  extract: 0,
  eventPost: 0,
  news: 0,
  revise: 0,
  survey: 0,
};

export function usageSummary(logs: UsageLog[], now: Date) {
  const byKind = { ...EMPTY_BY_KIND };
  for (const kind of Object.keys(byKind) as UsageKind[]) {
    byKind[kind] = monthSpentUsd(
      logs.filter((l) => l.kind === kind),
      now,
    );
  }
  return { spentUsd: monthSpentUsd(logs, now), byKind };
}

export const useSettingsActions = () => ({
  addAllowlist: useMutation({ mutationFn: addToAllowlist }).mutateAsync,
  removeAllowlist: useMutation({ mutationFn: removeFromAllowlist }).mutateAsync,
  saveSection: useMutation({ mutationFn: saveSettingsSection }).mutateAsync,
  saveLimits: useMutation({ mutationFn: saveLimits }).mutateAsync,
  saveAutoSchedule: useMutation({ mutationFn: saveAutoSchedule }).mutateAsync,
  saveClaudeModels: useMutation({ mutationFn: saveClaudeModels }).mutateAsync,
  addSample: useMutation({ mutationFn: addStyleSample }).mutateAsync,
  deleteSample: useMutation({ mutationFn: deleteStyleSample }).mutateAsync,
});

export type ClaudeModelList = { models: ModelInfo[]; fetchedAt: string | null; stale: boolean };

/** 설정 「Claude 모델」의 선택지. 서버가 하루 한 번 Models API에서 받아 둔 목록이다. */
export function useClaudeModels(enabled = true) {
  return useQuery({
    queryKey: ['claude', 'models'],
    enabled,
    queryFn: async (): Promise<ClaudeModelList> => {
      const token = await getIdTokenOrThrow();
      const res = await fetch('/api/claude/models', {
        headers: { authorization: `Bearer ${token}` },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? '모델 목록을 불러오지 못했습니다');
      return body;
    },
    // 서버가 이미 제한 시간 안에 저장 목록으로 대체한다. 다시 부르면 기다림만 늘어난다.
    retry: false,
    staleTime: 60_000,
  });
}
