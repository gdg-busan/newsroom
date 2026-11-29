import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { surveyErrorResponse } from '@/features/import-survey/api/error-response.server';
import { surveyDeps } from '@/features/import-survey/api/route-deps.server';
import { buildOverview } from '@/features/import-survey/api/themes.server';

export const maxDuration = 300;

export async function POST(req: Request) {
  try {
    await verifyOperator(req);
    const deps = surveyDeps();
    return Response.json({ overview: await buildOverview(deps) });
  } catch (e) {
    if (e instanceof OperatorError)
      return Response.json({ error: e.message }, { status: e.status });
    return surveyErrorResponse(e, '종합을 만들지 못했습니다.');
  }
}
