import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { SheetAccessError, SheetFormatError } from '@/shared/lib/google/sheets.server';
import { SheetsUnavailableError, SheetUrlError } from './classify.server';
import {
  EventNotFoundError,
  SurveyHeaderMismatchError,
  SurveyTooLargeError,
} from './save-survey.server';
import { SurveyNotFoundError } from './themes.server';

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** 설문 경로의 오류를 `{ error }` 응답으로 바꾼다. 본문·토큰은 싣지 않고 로그에는 오류 이름만 남긴다. */
export function surveyErrorResponse(e: unknown, fallback: string): Response {
  if (e instanceof SheetUrlError) return fail(400, 'Google 시트 주소가 아닙니다.');
  if (e instanceof SheetsUnavailableError)
    return fail(409, 'Google 시트를 읽을 수 없습니다. 개발 담당에게 Google 연결을 요청해 주세요.');
  if (e instanceof SheetAccessError)
    return fail(
      409,
      '시트를 열 수 없습니다. contact.gdgbusan@gmail.com에 보기 권한이 있는지 확인해 주세요.',
    );
  if (e instanceof SheetFormatError)
    return fail(409, '설문 응답 탭(첫 칸이 「타임스탬프」)을 찾지 못했습니다.');
  if (e instanceof SurveyHeaderMismatchError)
    return fail(409, '시트의 문항이 바뀌었습니다. 다시 가져와 주세요.');
  if (e instanceof SurveyTooLargeError) return fail(409, '응답이 너무 많아 저장할 수 없습니다.');
  if (e instanceof BudgetExceededError) return fail(409, '이번 달 Claude 사용 한도에 도달했습니다');
  if (e instanceof EventNotFoundError) return fail(404, '행사를 찾을 수 없습니다');
  if (e instanceof SurveyNotFoundError) return fail(404, '가져온 설문이 없습니다');
  if (
    e instanceof ClaudeRefusalError ||
    e instanceof ClaudeFormatError ||
    e instanceof ClaudeContinuationLimitError
  )
    return fail(502, `${fallback} 잠시 후 다시 시도해 주세요`);
  console.error(fallback, e instanceof Error ? e.name : 'unknown');
  return fail(500, fallback);
}

export { fail as surveyFail };
