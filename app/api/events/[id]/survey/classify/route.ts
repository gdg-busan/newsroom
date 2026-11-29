import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { classifySurvey } from '@/features/import-survey/api/classify.server';
import { surveyErrorResponse } from '@/features/import-survey/api/error-response.server';
import { surveyDeps } from '@/features/import-survey/api/route-deps.server';

export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
    const deps = surveyDeps();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const sheetUrl = typeof body?.sheetUrl === 'string' ? body.sheetUrl : '';
    return Response.json(await classifySurvey(deps, id, sheetUrl));
  } catch (e) {
    if (e instanceof OperatorError)
      return Response.json({ error: e.message }, { status: e.status });
    return surveyErrorResponse(e, '설문 열을 분류하지 못했습니다.');
  }
}
