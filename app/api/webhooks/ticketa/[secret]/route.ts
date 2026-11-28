import { timingSafeEqual } from 'node:crypto';
import { requestGeneration } from '@/features/generate-post/api/request-generation.server';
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

  const db = adminDb();
  const outcome = await handleWebhook(
    { deliveryId: req.headers.get('ticketaco-webhook-delivery-id'), body },
    webhookDeps(apiKey, db, async (eventId) => {
      await requestGeneration(
        { eventId, stage: 'deadlineReminder' },
        { db, token: githubDispatchToken() },
      );
    }),
  );
  console.log(`티켓타코 웹훅 ${outcome}`);
  return Response.json({ ok: true }, { status: 200 });
}
