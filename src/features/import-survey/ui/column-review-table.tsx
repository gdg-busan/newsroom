// biome-ignore-all lint/a11y/noRedundantRoles: 좁은 화면에서 표 요소의 display를 바꾸면 일부 화면 낭독기가 표 의미를 잃으므로 역할을 명시한다.
'use client';

import { useId, useState } from 'react';
import {
  COLUMN_KINDS,
  type ColumnKind,
  forcedExclude,
  SURVEY_CATEGORIES,
  SURVEY_CATEGORY_LABELS,
  type SurveyCategory,
  type SurveyColumn,
} from '@/entities/survey';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

const KIND_LABELS: Record<ColumnKind, string> = {
  scale: '점수',
  choice: '선택',
  text: '주관식',
  exclude: '제외',
};
const TH = 'border-b border-border px-3 py-2 text-left text-[13px] font-semibold text-muted';
const TD = 'border-b border-line px-3 py-2.5 align-top max-sm:border-b-0 max-sm:px-0 max-sm:py-1';

type Props = { columns: SurveyColumn[]; onChange: (columns: SurveyColumn[]) => void };

/** 분류 결과를 고치는 표. 개인정보 열은 서버 규칙으로 제외되므로 바꿀 수 없다. */
export function ColumnReviewTable({ columns, onChange }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const patch = (i: number, next: Partial<SurveyColumn>) =>
    onChange(columns.map((c, j) => (j === i ? { ...c, ...next } : c)));

  return (
    <div className="relative overflow-x-auto">
      <table role="table" className="w-full border-collapse max-sm:block">
        <caption className="sr-only">설문 열 분류</caption>
        <thead role="rowgroup" className="max-sm:sr-only">
          <tr role="row">
            <th role="columnheader" scope="col" className={TH}>
              열 제목
            </th>
            <th role="columnheader" scope="col" className={TH}>
              종류
            </th>
            <th role="columnheader" scope="col" className={TH}>
              공통 항목
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {columns.map((c, i) => {
            const locked = forcedExclude(c.header, []);
            const label = c.kind === 'scale' ? '점수 대응' : '긍정 값';
            const detail = !locked && (c.kind === 'scale' || c.kind === 'choice');
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: 열 순서가 곧 식별자이고 제목은 겹칠 수 있다
              <Row key={i}>
                <td role="cell" className={`${TD} max-sm:font-semibold`}>
                  <span>{c.header}</span>
                  {locked && <span className="ml-2 text-[13px] text-muted">개인정보</span>}
                  {detail && (
                    <div className="mt-1">
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        aria-expanded={open === i}
                        onClick={() => setOpen(open === i ? null : i)}
                      >
                        <span className="sr-only">{c.header}</span> {label}{' '}
                        {open === i ? '접기' : '펼치기'}
                      </Button>
                    </div>
                  )}
                  {detail && open === i && (
                    <Detail column={c} onChange={(next) => patch(i, next)} />
                  )}
                </td>
                <td
                  role="cell"
                  className={`${TD} max-sm:before:block max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-['종류']`}
                >
                  <Select
                    value={c.kind}
                    disabled={locked}
                    onValueChange={(v) => patch(i, { kind: v as ColumnKind })}
                  >
                    <SelectTrigger
                      size="sm"
                      className="w-full min-w-0 sm:w-28"
                      aria-label={`${c.header} 종류 ${KIND_LABELS[c.kind]}`}
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {COLUMN_KINDS.map((k) => (
                        <SelectItem key={k} value={k}>
                          {KIND_LABELS[k]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </td>
                <td
                  role="cell"
                  className={`${TD} max-sm:before:block max-sm:before:text-[13px] max-sm:before:text-muted max-sm:before:content-['공통_항목']`}
                >
                  {c.kind === 'exclude' ? (
                    <span className="text-muted">-</span>
                  ) : (
                    <Select
                      value={c.category}
                      onValueChange={(v) => patch(i, { category: v as SurveyCategory })}
                    >
                      <SelectTrigger
                        size="sm"
                        className="w-full min-w-0 sm:w-52"
                        aria-label={`${c.header} 공통 항목 ${SURVEY_CATEGORY_LABELS[c.category]}`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SURVEY_CATEGORIES.map((k) => (
                          <SelectItem key={k} value={k}>
                            {SURVEY_CATEGORY_LABELS[k]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </td>
              </Row>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <tr
      role="row"
      className="max-sm:grid max-sm:gap-1 max-sm:border-b max-sm:border-line max-sm:px-1 max-sm:py-3"
    >
      {children}
    </tr>
  );
}

function Detail({
  column,
  onChange,
}: {
  column: SurveyColumn;
  onChange: (next: Partial<SurveyColumn>) => void;
}) {
  const [added, setAdded] = useState('');
  // 비운 점수는 대응에서 빼지만 칸은 남겨 다시 넣을 수 있게 처음 값 목록을 기억한다.
  const [initialValues] = useState(() => Object.keys(column.scale ?? {}));
  const id = useId();
  if (column.kind === 'scale') {
    const scale = column.scale ?? {};
    const values = [...new Set([...initialValues, ...Object.keys(scale)])];
    if (values.length === 0)
      return <p className="mt-2 text-[13px] text-muted">점수 대응이 없습니다.</p>;
    return (
      <ul className="mt-2 grid gap-1.5">
        {values.map((value) => (
          <li key={value}>
            <div className="flex items-center gap-2 text-[13px]">
              <span className="min-w-0 flex-1 break-words">{value}</span>
              <Input
                type="number"
                min={1}
                max={5}
                step={1}
                value={scale[value] ?? ''}
                aria-label={`${value} 점수`}
                className="h-8 w-16"
                onChange={(e) => {
                  const { [value]: _, ...rest } = scale;
                  const v = e.target.value;
                  onChange({ scale: v === '' ? rest : { ...rest, [value]: Number(v) } });
                }}
              />
            </div>
          </li>
        ))}
      </ul>
    );
  }
  const positives = column.positiveValues ?? [];
  const add = () => {
    const v = added.trim();
    if (v && !positives.includes(v)) onChange({ positiveValues: [...positives, v] });
    setAdded('');
  };
  return (
    <div className="mt-2 grid gap-1.5">
      {positives.length === 0 && <p className="text-[13px] text-muted">긍정 값이 없습니다.</p>}
      {positives.map((v) => (
        <div key={v} className="flex items-center gap-2 text-[13px]">
          <Checkbox
            id={`${id}-${v}`}
            checked
            onCheckedChange={() => onChange({ positiveValues: positives.filter((p) => p !== v) })}
          />
          <label htmlFor={`${id}-${v}`}>{v}</label>
        </div>
      ))}
      <div className="flex items-center gap-2">
        <Input
          value={added}
          aria-label="긍정 값 추가"
          className="h-8"
          onChange={(e) => setAdded(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            add();
          }}
        />
        <Button type="button" variant="outline" size="sm" onClick={add}>
          추가
        </Button>
      </div>
    </div>
  );
}
