import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { surveyErrorResponse } from '@/features/import-survey/api/error-response.server';
import { surveyDeps } from '@/features/import-survey/api/route-deps.server';
import { buildThemes } from '@/features/import-survey/api/themes.server';

export const maxDuration = 300;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
    const deps = surveyDeps();
    const { id } = await params;
    return Response.json({ themes: await buildThemes(deps, id) });
  } catch (e) {
    if (e instanceof OperatorError)
      return Response.json({ error: e.message }, { status: e.status });
    return surveyErrorResponse(e, '주관식 답변을 요약하지 못했습니다.');
  }
}
