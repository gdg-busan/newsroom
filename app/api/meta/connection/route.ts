import { z } from 'zod';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { META_PLATFORMS } from '@/shared/lib/meta';
import { MetaGraphError } from '@/shared/lib/meta/graph.server';
import {
  fetchMetaAccount,
  readMetaConnection,
  TOKEN_LIFETIME_MS,
  toConnectionStatus,
  writeMetaAccount,
} from '@/shared/lib/meta/tokens.server';

// 토큰은 저장만 하고 어떤 응답에도 담지 않는다.

const fail = (status: number, error: string) => Response.json({ error }, { status });
const platformSchema = z.enum(META_PLATFORMS);
const connectSchema = z.discriminatedUnion('platform', [
  z.object({
    platform: z.literal('instagram'),
    token: z.string().trim().min(1),
    accountId: z.string().trim().regex(/^\d+$/),
  }),
  z.object({ platform: z.literal('threads'), token: z.string().trim().min(1) }),
]);

async function guard(req: Request): Promise<Response | null> {
  try {
    await verifyOperator(req);
    return null;
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }
}

export async function GET(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  return Response.json(toConnectionStatus(await readMetaConnection(adminDb())), {
    headers: { 'Cache-Control': 'no-store' },
  });
}

export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const parsed = connectSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return fail(400, '플랫폼과 토큰을 입력해 주세요. Instagram은 숫자 계정 ID도 필요합니다');
  const { platform, token } = parsed.data;
  const accountId = parsed.data.platform === 'instagram' ? parsed.data.accountId : undefined;
  const target =
    parsed.data.platform === 'instagram' ? parsed.data : { platform: 'threads' as const };

  let me: { userId: string; username: string };
  try {
    me = await fetchMetaAccount(target, token, fetch);
    if (accountId && me.userId !== accountId)
      return fail(400, '입력한 계정 ID와 토큰의 계정이 다릅니다');
  } catch (e) {
    console.error(
      'meta connect failed',
      platform,
      e instanceof MetaGraphError ? e.code : 'unknown',
    );
    return fail(
      400,
      e instanceof MetaGraphError
        ? '토큰을 확인하지 못했습니다. 플랫폼에 맞는 장기 토큰인지 확인해 주세요'
        : 'Meta에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요',
    );
  }
  const now = Date.now();
  // Instagram 통합 로그인 토큰은 만료가 없다.
  const expiresAt =
    platform === 'instagram' ? null : new Date(now + TOKEN_LIFETIME_MS).toISOString();
  await writeMetaAccount(adminDb(), platform, {
    ...me,
    token,
    expiresAt,
    refreshedAt: new Date(now).toISOString(),
    refreshFailedAt: null,
  });
  return Response.json({ username: me.username, expiresAt });
}

export async function DELETE(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const parsed = z
    .object({ platform: platformSchema })
    .safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, '플랫폼을 골라 주세요');
  await writeMetaAccount(adminDb(), parsed.data.platform, null);
  return Response.json({ ok: true });
}
