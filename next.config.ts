import type { NextConfig } from 'next';

const config: NextConfig = {
  // `next dev`가 저장소의 AGENTS.md에 Next.js 안내 블록을 쓰지 않게 한다.
  agentRules: false,
};

export default config;
