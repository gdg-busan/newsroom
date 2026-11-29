'use client';

import { useState } from 'react';
import { type Survey, type SurveyColumn, themesToSummaryText } from '@/entities/survey';
import { useGoogleConnection } from '@/shared/lib/google';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import {
  classifySurveyRequest,
  rebuildThemesRequest,
  saveSurveyRequest,
} from '../api/survey-client';
import { ColumnReviewTable } from './column-review-table';

type Props = {
  eventId: string;
  sheetUrl: string;
  survey: Survey | null;
  /** 요약 글을 폼 입력칸에 채운다. 저장은 부모 폼의 저장 버튼이 한다. */
  onApplySummary: (text: string) => void;
};

const message = (e: unknown) => (e instanceof Error ? e.message : '요청하지 못했습니다');

/** 시트 응답을 가져와 열 분류를 확인·저장하고, 주관식 요약을 만족도 요약 칸에 넣는다. */
export function SurveyImport({ eventId, sheetUrl, survey, onApplySummary }: Props) {
  const connection = useGoogleConnection();
  const noPermission = connection.data ? !connection.data.canReadSheets : false;
  const [busy, setBusy] = useState<'classify' | 'save' | 'themes' | null>(null);
  const [columns, setColumns] = useState<SurveyColumn[] | null>(null);
  const [sheetTitle, setSheetTitle] = useState('');
  // 저장은 분류한 시트로 보낸다. 그 사이 링크 입력이 바뀌어도 열과 시트가 어긋나지 않는다.
  const [classifiedUrl, setClassifiedUrl] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [themes, setThemes] = useState<Survey['themes']>(null);
  const shownThemes = themes ?? survey?.themes ?? null;

  const run = (kind: NonNullable<typeof busy>, job: () => Promise<void>) => async () => {
    setBusy(kind);
    setError('');
    setStatus('');
    try {
      await job();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(null);
    }
  };

  const classify = run('classify', async () => {
    const out = await classifySurveyRequest(eventId, sheetUrl);
    setSheetTitle(out.sheetTitle);
    setClassifiedUrl(sheetUrl);
    setColumns(out.columns);
  });
  const save = run('save', async () => {
    if (!columns) return;
    const { responseCount } = await saveSurveyRequest(eventId, {
      sheetUrl: classifiedUrl,
      columns,
    });
    setColumns(null);
    setThemes(null);
    setStatus(`응답 ${responseCount}건을 가져왔습니다.`);
  });
  const rebuild = run('themes', async () => {
    setThemes(await rebuildThemesRequest(eventId));
    setStatus('요약을 다시 만들었습니다.');
  });

  return (
    // 폼 안에 들어가므로 입력칸의 Enter가 「후기 재료 저장」을 제출하지 않게 막는다.
    <fieldset
      className="m-0 grid min-w-0 gap-4 border-0 p-0"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
      }}
    >
      <div className="grid gap-1">
        <h3 className="text-base">설문 응답</h3>
        {survey && (
          <p className="text-[13px] text-muted">
            {survey.sheetTitle} · 응답 {survey.responseCount}건
          </p>
        )}
      </div>

      <div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={!sheetUrl || noPermission || busy !== null}
            onClick={classify}
          >
            {busy === 'classify' ? '분류하는 중' : '응답 가져오기'}
          </Button>
          {noPermission && (
            <p className="text-[13px] text-muted">
              시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.
            </p>
          )}
          {!sheetUrl && !noPermission && (
            <p className="text-[13px] text-muted">
              설문 시트 링크를 넣고 「응답 가져오기」를 누릅니다.
            </p>
          )}
        </div>
        <div role="alert">{error && <ErrorText className="mt-2">{error}</ErrorText>}</div>
        <p role="status" className="mt-2 text-[13px] text-muted empty:hidden">
          {status}
        </p>
      </div>

      {columns && (
        <div className="grid gap-3">
          <p className="text-[13px] text-muted">
            {sheetTitle} · 열 {columns.length}개를 분류했습니다. 고친 뒤 저장하면 응답이 저장됩니다.
          </p>
          <ColumnReviewTable columns={columns} onChange={setColumns} />
          <div className="flex flex-wrap gap-3">
            <Button type="button" disabled={busy !== null} onClick={save}>
              저장
            </Button>
            <Button type="button" variant="outline" onClick={() => setColumns(null)}>
              취소
            </Button>
          </div>
        </div>
      )}

      {survey && !columns && (
        <div className="flex flex-wrap gap-3">
          {shownThemes && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onApplySummary(themesToSummaryText(shownThemes));
                setStatus('만족도 요약 칸에 넣었습니다. 「후기 재료 저장」을 눌러 저장해 주세요.');
              }}
            >
              만족도 요약에 넣기
            </Button>
          )}
          <Button type="button" variant="outline" disabled={busy !== null} onClick={rebuild}>
            {busy === 'themes' ? '요약하는 중' : '요약 다시 만들기'}
          </Button>
        </div>
      )}
    </fieldset>
  );
}
