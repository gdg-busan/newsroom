'use client';

import { useState } from 'react';
import type { Post, Slide } from '@/entities/post';
import { Button, buttonVariants } from '@/shared/ui/button';

/** 받침이 있으면 「을」, 없으면 「를」. 한글이 아닌 글자로 끝나면 「를」로 둔다. */
function objectParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '을' : '를';
}

export function PostPreview({ post, cardUrls }: { post: Post; cardUrls: string[] }) {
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

  const { content } = post;
  const removed = (slide: Slide) => !!slide.photo && post.status === 'posted';
  return (
    <section aria-labelledby="post-preview-title" className="grid gap-6">
      <h2 id="post-preview-title" className="text-lg font-semibold">
        미리보기
      </h2>
      {/* 복사 결과를 늘 같은 자리에서 읽어 주도록 항상 렌더링한다. */}
      <p role="status" className="min-h-5 text-sm text-muted">
        {notice}
      </p>
      {content ? (
        <>
          <ul aria-label="카드 목록" className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {content.instagram.slides.map((slide, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 카드 번호가 곧 식별자이고 목록은 바뀌지 않는다
              <li key={i} className="grid content-start gap-2">
                {removed(slide) ? (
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
                    src={cardUrls[i]}
                    alt={slide.alt}
                    width={1080}
                    height={1350}
                    className="h-auto w-full rounded-[4px] border border-line"
                  />
                )}
                <div className="flex flex-wrap gap-2">
                  {!removed(slide) && (
                    <a
                      href={cardUrls[i]}
                      download={`card-${i + 1}.jpg`}
                      className={buttonVariants({ variant: 'outline', size: 'sm' })}
                    >
                      {i + 1}번 카드 이미지 받기
                    </a>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${i + 1}번 카드 대체 텍스트 복사`}
                    onClick={() => copy(slide.alt, `${i + 1}번 카드 대체 텍스트`)}
                  >
                    대체 텍스트 복사
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => copy(content.instagram.caption, '캡션')}
            >
              캡션 복사
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => copy(content.threads.text, '스레드 본문')}
            >
              스레드 본문 복사
            </Button>
          </div>
        </>
      ) : (
        <p>아직 만든 내용이 없습니다</p>
      )}
    </section>
  );
}
