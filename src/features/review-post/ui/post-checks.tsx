import { Check, TriangleAlert } from 'lucide-react';
import { STATUS_STYLE } from '@/shared/ui/tokens';

export const POST_ISSUES_ID = 'post-issues';

/** 검사 결과 목록. 승인 버튼이 `aria-describedby`로 이 목록을 가리킨다. */
export function PostChecks({ issues }: { issues: string[] }) {
  return (
    <ul id={POST_ISSUES_ID} className="text-sm">
      {issues.length === 0 ? (
        <li
          className="flex gap-2 border-t border-line py-2.5"
          style={{ color: STATUS_STYLE.approved.fg }}
        >
          <Check aria-hidden="true" className="mt-1 size-4 shrink-0" />
          <span>검사에서 찾은 문제가 없습니다</span>
        </li>
      ) : (
        issues.map((issue) => (
          <li
            key={issue}
            className="flex gap-2 border-t border-line py-2.5"
            style={{ color: STATUS_STYLE.needsRecheck.fg }}
          >
            <TriangleAlert aria-hidden="true" className="mt-1 size-4 shrink-0" />
            <span>{issue}</span>
          </li>
        ))
      )}
    </ul>
  );
}
