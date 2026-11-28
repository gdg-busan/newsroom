import type { NextConfig } from 'next';

const config: NextConfig = {
  // `next dev`가 저장소의 AGENTS.md에 Next.js 안내 블록을 쓰지 않게 한다.
  agentRules: false,
  // 카드 라우트가 실행 중에 읽는 글꼴을 Vercel 함수에 포함한다.
  outputFileTracingIncludes: {
    '/api/cards/[postId]/[slide]': ['./public/fonts/*.otf', './public/fonts/*.ttf'],
  },
};

export default config;
