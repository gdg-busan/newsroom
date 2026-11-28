import { expect, test } from 'vitest';
import { makeBlock } from '@/entities/meeting';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { extractMeeting } from './extract-meeting.server';

const fakeCaller = (result: unknown) => {
  const calls: Parameters<ClaudeCaller['structured']>[0][] = [];
  const caller = {
    structured: async (opts: Parameters<ClaudeCaller['structured']>[0]) => {
      calls.push(opts);
      return opts.schema.parse(result);
    },
  } as ClaudeCaller;
  return { caller, calls };
};

const input = {
  blocks: [makeBlock({ text: '다음주 금요일까지 포스터 만들기' })],
  attendees: [{ email: 'a@gdg.dev', name: 'a' }],
  today: '2026-11-28',
};
const base = { decisions: [], tasks: [], undecided: [], eventFieldProposals: [] };

test('참석자에 없는 담당자 이메일은 null로 바꾼다', async () => {
  const { caller, calls } = fakeCaller({
    ...base,
    tasks: [
      { title: '포스터', assigneeEmail: 'x@evil.dev', due: '2026-12-04' },
      { title: '장소', assigneeEmail: 'a@gdg.dev', due: null },
    ],
  });
  const out = await extractMeeting(caller, input);
  expect(out.tasks.map((t) => t.assigneeEmail)).toEqual([null, 'a@gdg.dev']);
  expect(calls[0]).toMatchObject({ kind: 'extract', effort: 'medium' });
  expect(calls[0].prompt).toContain('2026-11-28');
  expect(calls[0].prompt).toContain('a@gdg.dev');
});

test('행사 정보 제안의 key는 공개 정보 키만 허용한다', async () => {
  const { caller } = fakeCaller({
    ...base,
    eventFieldProposals: [{ key: 'secret', value: 'x', evidence: 'y' }],
  });
  await expect(extractMeeting(caller, input)).rejects.toThrow();
});
