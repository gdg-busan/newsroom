import type { NextConfig } from 'next';

const config: NextConfig = {
  // `next dev`가 저장소의 AGENTS.md에 Next.js 안내 블록을 쓰지 않게 한다.
  agentRules: false,
  // E2E는 에뮬레이터용 빌드를 `.next/e2e`에 따로 둔다. 개발 서버와 배포 빌드의 `.next`를 덮지 않기 위해서다.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // 카드 라우트가 실행 중에 읽는 글꼴과 로고를 Vercel 함수에 포함한다.
  outputFileTracingIncludes: {
    '/api/cards/[postId]/[slide]': ['./public/fonts/*.otf', './public/brand/*.png'],
  },
};

export default config;
