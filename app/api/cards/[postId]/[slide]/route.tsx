import { type Event, eventSchema } from '@/entities/event';
import { postColor, postSchema, standaloneLabel } from '@/entities/post';
import { renderCardJpeg } from '@/entities/post/api/render-card.server';
import { readPhotoJpeg } from '@/entities/review-photo/api/photo-repo.server';
import { cardSigningSecret } from '@/shared/config/env.server';
import { verifyCard } from '@/shared/lib/cards/sign.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

export const runtime = 'nodejs';

const notFound = () => new Response('Not Found', { status: 404 });

function eventSlug(event: Event | null) {
  const date = event?.public.date.value.replaceAll('-', '.');
  const name = event?.public.name.value || event?.title;
  return ['GDG Busan', date, name].filter(Boolean).join(' · ');
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ postId: string; slide: string }> },
) {
  const { postId, slide: slideParam } = await params;
  if (!/^\d{1,2}$/.test(slideParam)) return notFound();
  const slideIndex = Number(slideParam);
  const sig = new URL(req.url).searchParams.get('sig') ?? '';
  if (!verifyCard(postId, slideIndex, sig, cardSigningSecret())) {
    return new Response('Forbidden', { status: 403 });
  }

  const db = adminDb();
  const snap = await db.doc(`posts/${postId}`).get();
  const post = snap.exists ? postSchema.safeParse({ ...snap.data(), id: postId }) : null;
  const slides = post?.success ? post.data.content?.instagram.slides : undefined;
  const slide = slides?.[slideIndex];
  if (!post?.success || !slides || !slide) return notFound();

  const jpegResponse = (jpeg: Buffer) =>
    new Response(new Uint8Array(jpeg), {
      headers: {
        'Content-Type': 'image/jpeg',
        // 게시 전에는 글이 바뀔 수 있다.
        'Cache-Control':
          post.data.status === 'posted'
            ? 'public, max-age=31536000, immutable'
            : 'private, max-age=0, no-store',
      },
    });

  // 사진 카드는 올린 원본 JPEG(1080×1350)를 그대로 내보낸다. 사진을 지웠으면 404다.
  if (slide.photo) {
    const photo = await readPhotoJpeg(db, slide.photo);
    return photo ? jpegResponse(photo) : notFound();
  }

  let event: Event | null = null;
  if (post.data.kind === 'event' && post.data.eventId) {
    const eventSnap = await db.doc(`events/${post.data.eventId}`).get();
    const parsed = eventSnap.exists
      ? eventSchema.safeParse({ ...eventSnap.data(), id: eventSnap.id })
      : null;
    event = parsed?.success ? parsed.data : null;
  }

  const jpeg = await renderCardJpeg({
    slide,
    index: slideIndex,
    total: slides.length,
    color: postColor(post.data.kind, event?.color, 'blue'),
    slug:
      post.data.kind === 'event'
        ? eventSlug(event)
        : `GDG Busan · ${standaloneLabel(post.data.kind)}`,
  });
  return jpegResponse(jpeg);
}
