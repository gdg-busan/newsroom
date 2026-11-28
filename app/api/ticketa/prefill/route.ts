import { z } from 'zod';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { fetchPrefill } from '@/features/link-ticketa/api/prefill.server';
import { parseTicketaUrl } from '@/shared/lib/ticketa';

const bodySchema = z.object({ url: z.string().max(2000) });
const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  const target = body.success ? parseTicketaUrl(body.data.url) : null;
  if (!target) return fail(400, '티켓타코 행사 링크가 아닙니다');

  try {
    return Response.json({ proposals: await fetchPrefill(target.canonicalUrl) });
  } catch {
    return fail(502, '티켓타코 페이지를 읽지 못했습니다');
  }
}
