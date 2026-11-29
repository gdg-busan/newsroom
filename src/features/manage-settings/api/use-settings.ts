'use client';

import { useMutation } from '@tanstack/react-query';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  addToAllowlist,
  removeFromAllowlist,
  saveAutoSchedule,
  saveLimits,
  saveSettingsSection,
  subscribeSettings,
} from '@/entities/settings';
import { addStyleSample, deleteStyleSample, subscribeStyleSamples } from '@/entities/style-sample';
import { monthSpentUsd, type UsageKind, type UsageLog } from '@/shared/lib/claude';
import { seoulMonthKey } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
import { useFirestoreQuery } from '@/shared/lib/query';

export const useSettings = () => useFirestoreQuery(['settings'], subscribeSettings);
export const useStyleSamples = () => useFirestoreQuery(['styleSamples'], subscribeStyleSamples);

/** 이번 달(서울) 사용 로그. 로그는 서버만 쓰고 `monthKey`를 함께 저장한다. */
export function useMonthUsage(now: Date = new Date()) {
  const monthKey = seoulMonthKey(now.toISOString());
  return useFirestoreQuery<UsageLog[]>(['usageLogs', monthKey], (onData, onError) =>
    onSnapshot(
      query(collection(getDb(), 'usageLogs'), where('monthKey', '==', monthKey)),
      (snap) => onData(snap.docs.map((d) => ({ ...(d.data() as Omit<UsageLog, 'id'>), id: d.id }))),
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
  addSample: useMutation({ mutationFn: addStyleSample }).mutateAsync,
  deleteSample: useMutation({ mutationFn: deleteStyleSample }).mutateAsync,
});
