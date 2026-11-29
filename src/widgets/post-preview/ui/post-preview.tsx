'use client';

import { useState } from 'react';
import type { Post } from '@/entities/post';
import { Button, buttonVariants } from '@/shared/ui/button';

type OnCopy = (text: string, what: string) => void;

/** 받침이 있으면 「을」, 없으면 「를」. 한글이 아닌 글자로 끝나면 「를」로 둔다. */
function objectParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를';
}

/** 복사하고 결과 문구를 돌려준다. 문구는 페이지에 하나 있는 `role="status"`에 그린다. */
export function useCopyNotice() {
  const [notice, setNotice] = useState('');

  async function copy(text: string, what: string) {
    // 클릭 안에서 바로 써야 Safari가 사용자 동작으로 인정한다. 쓰기를 시작한 뒤에 안내를 바꾼다.
    const written = new Promise((resolve) => resolve(navigator.clipboard.writeText(text)));
    // 같은 문구를 다시 알리려고 먼저 비운다.
    setNotice('');
    try {
      await written;
      await new Promise((resolve) => setTimeout(resolve, 0));
      setNotice(`${what}${objectParticle(what)} 복사했습니다`);
    } catch {
      setNotice('복사하지 못했습니다. 직접 선택해 복사해 주세요');
    }
  }

  return { notice, copy };
}

/** 카드 한 장의 이미지(게시 후 지운 사진이면 안내)와 「이미지 받기」·「대체 텍스트 복사」. */
export function CardPreview({
  post,
  index,
  cardUrl,
  onCopy,
}: {
  post: Post;
  index: number;
  cardUrl: string;
  onCopy: OnCopy;
}) {
  const slide = post.content?.instagram.slides[index];
  if (!slide) return null;
  const n = index + 1;
  const removed = !!slide.photo && post.status === 'posted';
  return (
    <div className="grid content-start gap-2">
      {removed ? (
        // 게시가 끝나면 사진을 지운다. 게시물에는 이미 올라가 있다.
        <div className="grid aspect-[4/5] w-full content-center justify-items-center gap-2 rounded-[4px] border border-line p-4 text-center text-sm text-muted">
          <p>게시 후 사진을 지웠습니다</p>
          {post.publishedUrls.instagram && (
            <a href={post.publishedUrls.instagram} className="text-ink underline">
              게시물 보기
            </a>
          )}
        </div>
      ) : (
        // biome-ignore lint/performance/noImgElement: 서명된 카드 주소를 그대로 보여 준다
        <img
          src={cardUrl}
          alt={slide.alt}
          width={1080}
          height={1350}
          className="h-auto w-full rounded-[4px] border border-line"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {!removed && (
          <a
            href={cardUrl}
            download={`card-${n}.jpg`}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <span className="sr-only">{n}번 카드</span> 이미지 받기
          </a>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => onCopy(slide.alt, `${n}번 카드 대체 텍스트`)}
        >
          <span className="sr-only">{n}번 카드</span> 대체 텍스트 복사
        </Button>
      </div>
    </div>
  );
}

/** 카드 목록과 캡션·스레드 본문 복사. 좁은 화면의 「미리보기」 탭에 쓴다. */
export function PostPreview({
  post,
  cardUrls,
  onCopy,
}: {
  post: Post;
  cardUrls: string[];
  onCopy: OnCopy;
}) {
  const { content } = post;
  if (!content) return <p>아직 만든 내용이 없습니다</p>;
  return (
    <div className="grid gap-6">
      <ul aria-label="카드 목록" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {content.instagram.slides.map((_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: 카드 번호가 곧 식별자이고 목록은 바뀌지 않는다
          <li key={i}>
            <CardPreview post={post} index={i} cardUrl={cardUrls[i]} onCopy={onCopy} />
          </li>
        ))}
      </ul>
      <CopyTextButtons post={post} onCopy={onCopy} />
    </div>
  );
}

/** 「캡션 복사」·「스레드 본문 복사」. */
export function CopyTextButtons({ post, onCopy }: { post: Post; onCopy: OnCopy }) {
  const { content } = post;
  if (!content) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        variant="outline"
        onClick={() => onCopy(content.instagram.caption, '캡션')}
      >
        캡션 복사
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={() => onCopy(content.threads.text, '스레드 본문')}
      >
        스레드 본문 복사
      </Button>
    </div>
  );
}
