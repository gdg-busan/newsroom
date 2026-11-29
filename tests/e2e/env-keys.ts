/** env 파일 내용들에서 키 이름만 모아 모두 빈 값으로 둔다. 값은 읽어 들이지 않는다. */
export function blankEnvKeys(contents: string[]): Record<string, string> {
  const keys = contents.flatMap((text) =>
    text
      .split('\n')
      .map((line) => line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1])
      .filter((key): key is string => !!key),
  );
  return Object.fromEntries(keys.map((key) => [key, '']));
}

/** 글 생성 dispatch를 받는 가짜 GitHub API(`dispatch-stub.mjs`)의 포트. */
export const DISPATCH_STUB_PORT = 3101;

/** 구글 포토 짧은 링크·공유 페이지·사진 주소를 함께 흉내 내는 가짜 서버(`google-photos-stub.mjs`)의 포트. */
export const GOOGLE_PHOTOS_STUB_PORT = 3104;
