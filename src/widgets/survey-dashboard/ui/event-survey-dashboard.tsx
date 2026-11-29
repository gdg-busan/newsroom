'use client';

import {
  type ColumnStat,
  eventDashboard,
  type Survey,
  type SurveyCategory,
  subscribeSurvey,
} from '@/entities/survey';
import { seoulDate } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { percent, StatBar } from './stat-bar';

const score = (v: number | null) => (v === null ? '문항 없음' : `${v.toFixed(2)} / 5`);
const rate = (v: number | null) => (v === null ? '문항 없음' : percent(v));

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid content-between gap-2 border border-line bg-sheet p-4">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="font-mono text-2xl font-semibold">{value}</span>
    </div>
  );
}

function BarGroup({ title, stats }: { title: string; stats: ColumnStat[] }) {
  if (!stats.length) return null;
  return (
    <div className="grid gap-1">
      <h3 className="text-base">{title}</h3>
      <ul className="border-b border-line">
        {stats.map((s, i) => (
          // 같은 제목의 열이 여럿일 수 있어 순번을 함께 쓴다.
          // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는 목록이다.
          <StatBar key={`${s.header}-${i}`} stat={s} />
        ))}
      </ul>
    </div>
  );
}

const THEME_GROUPS: { key: 'good' | 'improve' | 'topics'; title: string }[] = [
  { key: 'good', title: '우수 평가' },
  { key: 'improve', title: '개선 요청' },
  { key: 'topics', title: '희망 주제' },
];

/** 주관식 열의 원문 답. 분류(좋았던 점·개선점·희망 주제)별로 모은다. */
function rawAnswers(survey: Survey, category: SurveyCategory) {
  return survey.columns.flatMap((col, i) =>
    col.kind === 'text' && col.category === category
      ? survey.responses.flatMap((r) => {
          const v = r[String(i)];
          return typeof v === 'string' && v.trim() ? [v] : [];
        })
      : [],
  );
}

function Themes({ survey }: { survey: Survey }) {
  const themes = survey.themes;
  if (!themes) return <p className="text-sm text-muted">주관식 요약이 아직 없습니다.</p>;
  return (
    <div className="grid gap-5">
      {THEME_GROUPS.map(({ key, title }) => {
        const raw = rawAnswers(survey, key);
        return (
          <div key={key} className="grid gap-2 border-t border-line pt-3">
            <h4 className="text-base">{title}</h4>
            {themes[key].length ? (
              <ul className="grid gap-2">
                {themes[key].map((t, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: 같은 핵심어가 겹칠 수 있고 순서가 바뀌지 않는다.
                  <li key={`${t.keyword}-${i}`} className="grid gap-0.5">
                    <p>
                      <span className="font-semibold">{t.keyword}</span>
                      <span className="ml-2 text-[13px] text-muted">응답 {t.count}건</span>
                    </p>
                    <p className="text-sm">{t.summary}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">요약할 답이 없습니다.</p>
            )}
            {raw.length > 0 && (
              <details>
                <summary className="cursor-pointer text-[13px] text-muted">
                  원문 보기 ({raw.length}건)
                </summary>
                <ul className="mt-2 grid gap-1 text-sm">
                  {raw.map((text, i) => (
                    // 같은 답이 여러 번 나올 수 있어 순번을 함께 쓴다.
                    // biome-ignore lint/suspicious/noArrayIndexKey: 순서가 바뀌지 않는 원문 목록이다.
                    <li key={i}>{text}</li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        );
      })}
      <div className="grid gap-2 border-t border-line pt-3">
        <h4 className="text-base">운영 시사점</h4>
        {themes.insights.length ? (
          <ul className="grid list-disc gap-1 pl-5 text-sm">
            {themes.insights.map((s, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 같은 문장이 겹칠 수 있고 순서가 바뀌지 않는다.
              <li key={`${i}-${s}`}>{s}</li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">정리한 시사점이 없습니다.</p>
        )}
      </div>
    </div>
  );
}

export function EventSurveyDashboard({ eventId }: { eventId: string }) {
  const survey = useFirestoreQuery<Survey | null>(['surveys', eventId], (onData, onError) =>
    subscribeSurvey(eventId, onData, onError),
  );
  if (survey.isError)
    return (
      <ErrorState title="설문을 불러오지 못했습니다." onRetry={() => window.location.reload()} />
    );
  if (survey.isPending) return <Skeleton lines={3} />;
  if (!survey.data) return <EmptyState title="아직 가져온 설문이 없습니다." />;

  const s = survey.data;
  const d = eventDashboard(s);
  return (
    <div className="grid gap-6">
      <p className="text-[13px] text-muted">
        응답 {d.responseCount}명 · {seoulDate(s.importedAt)} 가져옴
      </p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="응답 수" value={String(d.responseCount)} />
        <Tile label="전반 만족도" value={score(d.kpis.overall)} />
        <Tile label="도움 긍정률" value={rate(d.kpis.usefulness)} />
        <Tile label="재참여 의향" value={rate(d.kpis.revisit)} />
      </div>
      <BarGroup title="세션 항목" stats={d.session} />
      <BarGroup title="운영 세부" stats={d.ops} />
      <BarGroup title="이해도 분포" stats={d.difficulty} />
      <div className="grid gap-2">
        <h3 className="text-base">주관식 요약</h3>
        {s.truncated && (
          <p className="text-[13px] text-muted">일부 주관식 답은 길어서 잘라 저장했습니다.</p>
        )}
        <Themes survey={s} />
      </div>
    </div>
  );
}
