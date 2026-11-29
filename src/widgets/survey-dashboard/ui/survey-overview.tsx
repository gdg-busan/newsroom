'use client';

import Link from 'next/link';
import { useState } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import {
  overviewRows,
  type Survey,
  type SurveyOverview as SurveyOverviewDoc,
  subscribeSurveyOverview,
  subscribeSurveys,
} from '@/entities/survey';
import { rebuildOverviewRequest } from '@/features/import-survey';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';
import { percent } from './stat-bar';

const COLUMNS = [
  ['overall', '전반 만족도'],
  ['content', '세션 내용'],
  ['relevance', '주제 적합도'],
  ['usefulness', '도움 정도'],
  ['ops', '운영'],
  ['networking', '네트워킹'],
  ['revisit', '재참여'],
] as const;

/** 표 칸의 값과 낮은 막대. 막대는 값을 보조할 뿐이라 스크린 리더에는 숫자만 읽힌다. */
function Cell({ ratio, text }: { ratio: number | null; text: string }) {
  if (ratio === null) return <span>—</span>;
  return (
    <div className="grid min-w-20 gap-1">
      <span className="font-mono">{text}</span>
      <div aria-hidden="true" className="h-2 w-full border border-line">
        <div className="h-full bg-ink" style={{ width: `${Math.min(1, ratio) * 100}%` }} />
      </div>
    </div>
  );
}

function Comparison({ events, surveys }: { events: Event[]; surveys: Survey[] }) {
  const byId = new Map(events.map((e) => [e.id, e]));
  const rows = overviewRows(
    surveys.flatMap((survey) => {
      const e = byId.get(survey.eventId);
      return e ? [{ eventId: e.id, title: e.title, date: e.public.date.value, survey }] : [];
    }),
  );
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full min-w-[44rem] border-collapse text-sm">
        <thead>
          <tr className="border-b border-ink text-left">
            <th scope="col" className="py-2 pr-4 font-semibold">
              행사
            </th>
            {COLUMNS.map(([key, label]) => (
              <th key={key} scope="col" className="px-2 py-2 font-semibold">
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.eventId} className="border-b border-line align-top">
              <th scope="row" className="py-3 pr-4 text-left font-normal">
                <Link href={`/events/${r.eventId}#sec-survey`}>{r.title}</Link>
                <span className="block font-mono text-[13px] text-muted">{r.date}</span>
              </th>
              {COLUMNS.map(([key]) => {
                const v = r.values[key];
                // 재참여는 선택 문항이라 긍정률, 나머지는 평균을 보인다.
                const [ratio, text] =
                  key === 'revisit'
                    ? [v?.positiveRate ?? null, percent(v?.positiveRate ?? null)]
                    : [v?.mean == null ? null : v.mean / 5, v?.mean?.toFixed(2) ?? '—'];
                return (
                  <td key={key} className="px-2 py-3">
                    <Cell ratio={ratio} text={text} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Items({
  title,
  items,
  names,
}: {
  title: string;
  items: SurveyOverviewDoc['items'];
  names: Map<string, string>;
}) {
  return (
    <div className="grid gap-2 border-t border-line pt-3">
      <h3 className="text-base">{title}</h3>
      {items.length ? (
        <ul className="grid gap-3">
          {items.map((it, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 같은 핵심어가 겹칠 수 있고 순서가 바뀌지 않는다.
            <li key={`${it.keyword}-${i}`} className="grid gap-0.5">
              <p className="font-semibold">{it.keyword}</p>
              <p className="text-sm">{it.summary}</p>
              <p className="text-[13px] text-muted">
                {it.eventIds.map((id) => names.get(id) ?? id).join(', ')}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">정리한 항목이 없습니다.</p>
      )}
    </div>
  );
}

function NextEvent({
  saved,
  names,
}: {
  saved: SurveyOverviewDoc | null;
  names: Map<string, string>;
}) {
  const [fresh, setFresh] = useState<SurveyOverviewDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const overview = fresh ?? saved;

  async function rebuild() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      setFresh(await rebuildOverviewRequest());
    } catch (e) {
      setError(e instanceof Error ? e.message : '종합을 만들지 못했습니다');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="next-event" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="next-event">다음 행사에 반영할 것</h2>
        <Button type="button" variant="outline" aria-disabled={busy} onClick={rebuild}>
          {overview ? '다시 정리' : '정리하기'}
        </Button>
      </div>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {busy && (
        <p role="status" className="text-sm text-muted">
          정리하는 중입니다.
        </p>
      )}
      {overview ? (
        <div className="grid gap-4">
          <Items title="반복해서 나온 개선 요청" items={overview.items} names={names} />
          <Items title="희망 주제" items={overview.topics} names={names} />
        </div>
      ) : (
        <p className="text-sm text-muted">아직 정리하지 않았습니다.</p>
      )}
    </section>
  );
}

export function SurveyOverview() {
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const surveys = useFirestoreQuery<Survey[]>(['surveys'], subscribeSurveys);
  const overview = useFirestoreQuery<SurveyOverviewDoc | null>(
    ['surveyOverview'],
    subscribeSurveyOverview,
  );
  if (events.isError || surveys.isError || overview.isError)
    return (
      <ErrorState title="설문을 불러오지 못했습니다." onRetry={() => window.location.reload()} />
    );
  if (events.isPending || surveys.isPending || overview.isPending) return <Skeleton lines={4} />;
  const names = new Map(events.data.map((e) => [e.id, e.title]));
  // 행사가 지워진 설문은 표에 그릴 수 없으므로 없는 것으로 본다.
  if (!surveys.data.some((sv) => names.has(sv.eventId)))
    return (
      <EmptyState title="가져온 설문이 없습니다. 행사 화면의 「후기 재료」에서 설문 시트를 가져와 주세요." />
    );
  return (
    <div className="grid gap-8">
      <Comparison events={events.data} surveys={surveys.data} />
      <NextEvent saved={overview.data} names={names} />
    </div>
  );
}
