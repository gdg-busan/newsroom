import { expect, test } from 'vitest';
import { blankEnvKeys } from './env-keys';

test('여러 env 파일 내용의 키 이름을 합쳐 모두 빈 값으로 만든다', () => {
  const example = '# 주석\nA_KEY=\nB_KEY=\n';
  const local = 'export C_KEY="x=y"\n  B_KEY = value\nnot a line\n#D_KEY=1\nlower_key=1\n';
  expect(blankEnvKeys([example, local])).toEqual({
    A_KEY: '',
    B_KEY: '',
    C_KEY: '',
    lower_key: '',
  });
});

test('값은 결과에 남지 않는다', () => {
  expect(Object.values(blankEnvKeys(['SECRET=real-value']))).toEqual(['']);
});
