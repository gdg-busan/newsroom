import { useId } from 'react';
import { cn } from '@/shared/lib/utils';

/** 흰 바탕 구역. 제목 줄 오른쪽에 `actions`(편집 버튼 등)를 둘 수 있다. */
export function Panel({
  title,
  titleId,
  description,
  actions,
  children,
  className,
  level = 2,
}: {
  /** 보통 글자. 입력 하나를 이름 짓는 패널이면 `Label`을 넣어 제목을 누르면 입력으로 가게 한다. */
  title: React.ReactNode;
  titleId?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  /** 하위 화면 제목(h2) 아래에 놓이면 3. 글자 모양은 패널 제목 그대로다. */
  level?: 2 | 3;
}) {
  const generatedId = useId();
  const id = titleId ?? generatedId;
  const Heading = level === 3 ? 'h3' : 'h2';
  return (
    <section
      aria-labelledby={id}
      className={cn('rounded-lg border border-line bg-sheet p-6 max-sm:p-4', className)}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div>
          <Heading id={id} className={level === 3 ? 'text-[18px] leading-[26px]' : undefined}>
            {title}
          </Heading>
          {description && <p className="text-[13px] leading-5 text-muted">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}
