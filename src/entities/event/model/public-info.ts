import { type Event, PUBLIC_FIELD_KEYS, PUBLIC_FIELD_LABELS, type PublicFieldKey } from './schema';

/** SNS 글에 쓸 수 있는 공개 정보. 확정이고 값이 있는 항목만 담는다. */
export function confirmedPublicInfo(event: Event): Partial<Record<PublicFieldKey, string>> {
  const info: Partial<Record<PublicFieldKey, string>> = {};
  for (const key of PUBLIC_FIELD_KEYS) {
    const { value, confirmed } = event.public[key];
    if (confirmed && value.trim() !== '') info[key] = value;
  }
  return info;
}

/** 이전이나 이후 중 한쪽이라도 확정이었고, 값이나 확정 여부가 바뀐 키. */
export function changedConfirmedKeys(prev: Event, next: Event): PublicFieldKey[] {
  return PUBLIC_FIELD_KEYS.filter((key) => {
    const a = prev.public[key];
    const b = next.public[key];
    return (a.confirmed || b.confirmed) && (a.value !== b.value || a.confirmed !== b.confirmed);
  });
}

/** 프롬프트에 넣을 공개 정보. 값이 있는 항목을 `라벨(키): 값` 줄로 잇는다. */
export function formatPublicInfo(info: Partial<Record<PublicFieldKey, string>>): string {
  return PUBLIC_FIELD_KEYS.filter((k) => info[k]?.trim())
    .map((k) => `${PUBLIC_FIELD_LABELS[k]}(${k}): ${info[k]}`)
    .join('\n');
}
