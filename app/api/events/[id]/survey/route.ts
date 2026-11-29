import { z } from 'zod';
import { surveyColumnSchema } from '@/entities/survey';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  surveyErrorResponse,
  surveyFail,
} from '@/features/import-survey/api/error-response.server';
import { surveyDeps } from '@/features/import-survey/api/route-deps.server';
import { saveSurvey } from '@/features/import-survey/api/save-survey.server';

export const maxDuration = 300;

// 저장 스키마는 느슨하게 두고, 운영진이 보낸 점수 대응은 여기서 1~5 정수만 받는다.
const bodySchema = z.object({
  sheetUrl: z.string(),
  columns: z.array(
    surveyColumnSchema.extend({
      scale: z.record(z.string(), z.number().int().min(1).max(5)).optional(),
    }),
  ),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { email } = await verifyOperator(req);
    const deps = surveyDeps();
    const { id } = await params;
    const body = bodySchema.safeParse(await req.json().catch(() => null));
    if (!body.success) return surveyFail(400, '요청 형식이 올바르지 않습니다.');
    return Response.json(await saveSurvey(deps, id, { ...body.data, by: email }));
  } catch (e) {
    if (e instanceof OperatorError)
      return Response.json({ error: e.message }, { status: e.status });
    return surveyErrorResponse(e, '설문을 저장하지 못했습니다.');
  }
}
