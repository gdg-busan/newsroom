'use client';

import { useState } from 'react';
import { PUBLIC_FIELD_LABELS, type PublicFieldKey } from '@/entities/event';
import { addTextBlocks } from '@/entities/meeting';
import { createTasks } from '@/entities/task';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { type Extraction, useExtractMeeting } from '../api/extract-client';

export type FieldProposal = Extraction['eventFieldProposals'][number];

type Props = {
  meetingId: string;
  eventId: string | null;
  email: string;
  getIdToken: () => Promise<string>;
  /** 값만 반영한다. 확정 여부는 바꾸지 않는다. */
  onApplyProposals?: (proposals: FieldProposal[]) => Promise<{ recheckCount: number }>;
  /** 공개 확정된 필드. 제안이 값을 바꾸면 안내한다. */
  confirmedKeys?: PublicFieldKey[];
};

type Picked = {
  tasks: Set<number>;
  decisions: Set<number>;
  undecided: Set<number>;
  proposals: Set<number>;
};
const empty = (): Picked => ({
  tasks: new Set(),
  decisions: new Set(),
  undecided: new Set(),
  proposals: new Set(),
});

export function ExtractionPanel({
  meetingId,
  eventId,
  email,
  getIdToken,
  onApplyProposals,
  confirmedKeys = [],
}: Props) {
  const extract = useExtractMeeting(meetingId, getIdToken);
  const [picked, setPicked] = useState<Picked>(empty);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saved, setSaved] = useState('');
  // 새 정리 요청 중이거나 실패했으면 이전 결과를 숨긴다.
  const data = extract.isSuccess ? extract.data : undefined;

  const toggle = (group: keyof Picked, i: number) =>
    setPicked((p) => {
      const next = new Set(p[group]);
      next.has(i) ? next.delete(i) : next.add(i);
      return { ...p, [group]: next };
    });

  async function save(d: Extraction) {
    setSaving(true);
    setSaveError('');
    setSaved('');
    const pick = <T,>(items: T[], set: Set<number>) => items.filter((_, i) => set.has(i));
    const clear = (...groups: (keyof Picked)[]) =>
      setPicked((p) => ({ ...p, ...Object.fromEntries(groups.map((g) => [g, new Set()])) }));
    // 쓰기마다 성공한 묶음의 선택을 지워, 재시도가 앞 묶음을 다시 쓰지 않게 한다.
    let step = '';
    let recheck = 0;
    try {
      const tasks = pick(d.tasks, picked.tasks);
      if (tasks.length > 0) {
        step = '할 일';
        await createTasks(
          tasks.map((t) => ({ ...t, status: 'open', eventId, meetingId, carriedFrom: [] })),
        );
        clear('tasks');
      }
      const memos = [
        ...pick(d.decisions, picked.decisions).map((t) => `결정: ${t}`),
        ...pick(d.undecided, picked.undecided).map((t) => `미정: ${t}`),
      ];
      if (memos.length > 0) {
        step = '결정 사항·미정 항목';
        await addTextBlocks(meetingId, 'memo', memos, email);
        clear('decisions', 'undecided');
      }
      const proposals = pick(d.eventFieldProposals, picked.proposals);
      if (proposals.length > 0) {
        step = '행사 정보 제안';
        recheck = (await onApplyProposals?.(proposals))?.recheckCount ?? 0;
        clear('proposals');
      }
      setSaved(
        recheck > 0
          ? `선택한 항목을 저장했습니다. 게시글 ${recheck}건이 재확인 필요로 바뀌었습니다.`
          : '선택한 항목을 저장했습니다.',
      );
    } catch {
      setSaveError(`${step}을(를) 저장하지 못했습니다. 다시 시도해 주세요.`);
    } finally {
      setSaving(false);
    }
  }

  const group = (
    legend: string,
    group: keyof Picked,
    items: { id: string; label: string; hint?: string }[],
  ) => (
    <fieldset className="grid gap-2 border-t border-line pt-4">
      <legend className="float-left mb-2 w-full text-sm font-semibold">{legend}</legend>
      {items.length === 0 && <p className="text-sm text-muted">뽑힌 항목이 없습니다.</p>}
      {items.map((it, i) => (
        <div key={it.id} className="flex items-start gap-2">
          <Checkbox
            id={`ex-${group}-${i}`}
            checked={picked[group].has(i)}
            onCheckedChange={() => toggle(group, i)}
          />
          <Label htmlFor={`ex-${group}-${i}`} className="grid gap-1 font-normal leading-snug">
            <span>{it.label}</span>
            {it.hint && <span className="text-[13px] text-muted">{it.hint}</span>}
          </Label>
        </div>
      ))}
    </fieldset>
  );

  const total = data ? Object.values(picked).reduce((n, s) => n + s.size, 0) : 0;

  return (
    <section aria-labelledby="extract-title" className="grid gap-4 border-t border-line pt-6">
      <h2 id="extract-title">회의 정리</h2>
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-busy={extract.isPending}
          disabled={extract.isPending}
          onClick={() => {
            setPicked(empty());
            setSaved('');
            extract.mutate();
          }}
        >
          회의 정리
        </Button>
        <p role="status" className="text-sm text-muted">
          {extract.isPending ? '정리하는 중' : saved}
        </p>
      </div>
      {extract.isError && <ErrorText role="alert">{extract.error.message}</ErrorText>}
      {data && (
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            save(data);
          }}
        >
          {group(
            '할 일',
            'tasks',
            data.tasks.map((t, i) => ({
              id: String(i),
              label: t.title,
              hint: [t.assigneeEmail, t.due].filter(Boolean).join(' · ') || undefined,
            })),
          )}
          {group(
            '결정 사항',
            'decisions',
            data.decisions.map((t, i) => ({ id: String(i), label: t })),
          )}
          {group(
            '미정 항목',
            'undecided',
            data.undecided.map((t, i) => ({ id: String(i), label: t })),
          )}
          {eventId &&
            group(
              '행사 정보 제안',
              'proposals',
              data.eventFieldProposals.map((p, i) => ({
                id: String(i),
                label: `${PUBLIC_FIELD_LABELS[p.key as PublicFieldKey]}: ${p.value}`,
                hint: `근거: ${p.evidence}${confirmedKeys.includes(p.key) ? ' · 공개 확정된 값을 바꿉니다' : ''}`,
              })),
            )}
          {saveError && <ErrorText role="alert">{saveError}</ErrorText>}
          <Button type="submit" size="sm" className="w-fit" disabled={saving || total === 0}>
            선택한 항목 저장
          </Button>
        </form>
      )}
    </section>
  );
}
