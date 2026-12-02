import type { Firestore } from 'firebase-admin/firestore';
import { type Event, eventSchema } from '@/entities/event';
import {
  cardFacts,
  hasPhotoSlides,
  MAX_PHOTOS_PER_CARD,
  photoRefsOf,
  postSchema,
  slideLayout,
  slidePhotosOf,
} from '@/entities/post';
import { renderCardJpeg } from '@/entities/post/api/render-card.server';
import { readPhotoJpeg } from '@/entities/review-photo/api/photo-repo.server';
import { type Survey, surveySchema } from '@/entities/survey';
import { cardSigningSecret } from '@/shared/config/env.server';
import { verifyCard } from '@/shared/lib/cards/sign.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

export const runtime = 'nodejs';

const notFound = () => new Response('Not Found', { status: 404 });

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

  let event: Event | null = null;
  if (post.data.kind === 'event' && post.data.eventId) {
    const eventSnap = await db.doc(`events/${post.data.eventId}`).get();
    const parsed = eventSnap.exists
      ? eventSchema.safeParse({ ...eventSnap.data(), id: eventSnap.id })
      : null;
    event = parsed?.success ? parsed.data : null;
  }

  const content = post.data.content;
  const layout = slideLayout(slide, slideIndex, slides.length, hasPhotoSlides(content));
  // 사진 카드는 그 카드의 모든 사진, 사진 표지·마무리는 고른 첫·마지막 사진을 패널 안에 그린다.
  const refs = photoRefsOf(content);
  // 카드에 그리지 않는 사진(5번째부터)은 읽지 않고, 없어도 404로 보지 않는다.
  const cardRefs = slidePhotosOf(slide).slice(0, MAX_PHOTOS_PER_CARD);
  const coverRef =
    layout === 'photoCover' ? refs[0] : layout === 'photoClosing' ? refs.at(-1) : undefined;
  const photoRefs = cardRefs.length > 0 ? cardRefs : coverRef ? [coverRef] : [];
  const jpegs = (await Promise.all(photoRefs.map((r) => readPhotoJpeg(db, r)))).filter(
    (j): j is Buffer => j !== null,
  );
  // 사진 카드의 사진을 하나라도 지웠으면 404다. 표지·마무리는 사진 없이 그린다.
  if (jpegs.length < cardRefs.length) return notFound();
  const [photoJpeg, ...extraPhotoJpegs] = jpegs;

  const survey = event ? await readSurvey(db, event.id) : null;
  // ponytail: 테마·날짜·장소·신청 인원·설문 숫자는 그릴 때마다 행사와 설문에서 다시 읽는다. 게시한 뒤 이 값이나
  // 틀 코드가 바뀌면 캐시가 없는 요청부터 게시한 글의 앱 미리보기가 게시물과 달라진다. 카드 테마 배포 때는
  // 미리보기 주소에 `&v=`가 새로 붙어 예전 immutable 캐시도 비켜 가므로, 이미 게시한 글의 미리보기가 새 디자인으로
  // 다시 그려진다. 인스타그램에 올라간 이미지는 바뀌지 않는다. 막으려면 게시할 때 테마와 사실(`cardFacts`)을
  // 글에 적어 두고 그 값을 먼저 쓴다.
  const jpeg = await renderCardJpeg({
    slide,
    index: slideIndex,
    total: slides.length,
    theme: event?.cardTheme ?? 'buildWithAi',
    layout,
    facts: cardFacts({
      event,
      post: post.data,
      survey,
      registeredCount: event?.ticketa.registeredCount ?? null,
    }),
    ...(photoJpeg ? { photoJpeg } : {}),
    ...(extraPhotoJpegs.length > 0 ? { extraPhotoJpegs } : {}),
  });
  return jpegResponse(jpeg);
}

/** 설문 문서. 없거나 깨졌으면 `null`(숫자 칸을 그리지 않는다). */
async function readSurvey(db: Firestore, eventId: string): Promise<Survey | null> {
  const snap = await db.doc(`surveys/${eventId}`).get();
  const parsed = snap.exists ? surveySchema.safeParse({ ...snap.data(), eventId }) : null;
  return parsed?.success ? parsed.data : null;
}
