import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { ticketaApiKey } from '@/shared/config/env.server';
import { createTicketaClient } from '@/shared/lib/ticketa/client.server';

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function GET(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const apiKey = ticketaApiKey();
  if (!apiKey) return Response.json({ events: [], disabled: true });
  try {
    return Response.json({ events: await createTicketaClient({ apiKey, fetch }).listEvents() });
  } catch (e) {
    console.error('티켓타코 행사 목록 실패', e instanceof Error ? e.name : 'unknown');
    return fail(502, '티켓타코 행사 목록을 불러오지 못했습니다');
  }
}
