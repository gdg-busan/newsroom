import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

const ROOTS = ['src', 'app'];
const FORBIDDEN = [
  /shadow-(?!none)/,
  /rounded-full/,
  /rounded-xl/,
  /rounded-2xl/,
  /bg-gradient/,
  /bg-linear/,
  /backdrop-blur/,
  /dark:/,
];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name);
    if (e.isDirectory()) return sources(path);
    return /\.(tsx?|css)$/.test(e.name) ? [path] : [];
  });
}

test('그림자·둥근 알약·그라데이션·블러·다크 테마 클래스를 쓰지 않는다', () => {
  const hits = ROOTS.flatMap(sources)
    // 이 검사 파일은 금지 목록 자체를 담고 있다.
    .filter((path) => !path.endsWith('no-generic-styles.test.ts'))
    // 색 점 `Dot`만 `rounded-full`을 쓸 수 있다. 다른 파일은 우회하지 않고 이 예외를 쓴다.
    .filter((path) => !path.endsWith('shared/ui/dot.tsx'))
    .flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .flatMap((line, i) =>
          FORBIDDEN.filter((re) => re.test(line)).map((re) => `${path}:${i + 1} ${re}`),
        ),
    );
  expect(hits).toEqual([]);
});
