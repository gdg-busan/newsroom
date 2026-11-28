import { timingSafeEqual } from 'node:crypto';
import { requestIfMissing } from '@/features/generate-post/api/request-generation.server';
import {
  handleWebhook,
  webhookDeps,
} from '@/features/sync-registrations/api/handle-webhook.server';
import {
  githubDispatchToken,
  ticketaApiKey,
  ticketaWebhookSecret,
} from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const MAX_BODY_BYTES = 64 * 1024;
/** 티켓타코는 10초 안의 응답을 기다린다. 외부 호출은 이 시간 안에 끝낸다. */
const DEADLINE_MS = 8000;
export const maxDuration = 15;

function secretMatches(given: string, expected: string): boolean {
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  // timingSafeEqual은 길이가 다르면 던지므로 길이를 먼저 비교한다.
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: Request, { params }: { params: Promise<{ secret: string }> }) {
  const expected = ticketaWebhookSecret();
  const apiKey = ticketaApiKey();
  const { secret } = await params;
  // 설정이 없거나 비밀값이 틀리면 경로가 있다는 사실도 알리지 않는다.
  if (!expected || !apiKey || !secretMatches(secret, expected)) {
    return new Response(null, { status: 404 });
  }

  if (Number(req.headers.get('content-length')) > MAX_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }
  const text = await req.text();
  if (Buffer.byteLength(text) > MAX_BODY_BYTES) return new Response(null, { status: 413 });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // 재전송을 막기 위해 200으로 받는다. 놓친 변경은 하루 한 번 동기화가 메운다.
    console.error('티켓타코 웹훅 본문 형식 오류');
    return new Response(null, { status: 200 });
  }

  const deadline = Date.now() + DEADLINE_MS;
  try {
    const db = adminDb();
    const outcome = await handleWebhook(
      { deliveryId: req.headers.get('ticketaco-webhook-delivery-id'), body },
      webhookDeps(
        apiKey,
        db,
        async (eventId) => {
          // 그사이 매일 일정이나 운영진이 먼저 만들었으면 다시 만들지 않는다.
          await requestIfMissing(
            { eventId, stage: 'deadlineReminder' },
            {
              db,
              token: githubDispatchToken(),
              signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
            },
          );
        },
        deadline,
      ),
    );
    // 실패는 5xx로 돌려 티켓타코가 다시 보내게 한다. 나머지는 모두 받은 것으로 처리한다.
    return Response.json(
      { ok: outcome !== 'failed' },
      { status: outcome === 'failed' ? 500 : 200 },
    );
  } catch (e) {
    console.error('티켓타코 웹훅 설정 오류', e instanceof Error ? e.name : 'unknown');
    return new Response(null, { status: 500 });
  }
}
