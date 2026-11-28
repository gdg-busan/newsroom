import {
  type ClientDeps,
  defaultPublishLog,
  defaultSleep,
  graphApi,
  type PublishCall,
  PublishStepError,
  runContainerFlow,
  stringField,
} from './graph.server';

const LIMIT_REACHED = '인스타그램 하루 게시 한도를 넘었습니다. 내일 다시 시도하세요.';
const IMAGE_FETCH_FAILED = [2207003, 2207052];

export function createInstagramClient({
  userId,
  token,
  fetch,
  sleep = defaultSleep,
  log = defaultPublishLog,
}: ClientDeps) {
  const api = graphApi('instagram', token, fetch);
  return {
    /** 카드 이미지(공개 HTTPS JPEG)를 캐러셀로 올린다. 대체 텍스트는 자식마다, 캡션은 캐러셀에만 넣는다. */
    publishCarousel(input: PublishCall & { imageUrls: string[]; alts: string[]; caption: string }) {
      return runContainerFlow({
        ...input,
        sleep,
        log,
        waitAfterCreateMs: 0,
        status: async (id) =>
          stringField(await api.get(`/${id}`, { fields: 'status_code' }), 'status_code'),
        create: async () => {
          const children: string[] = [];
          for (const [i, image_url] of input.imageUrls.entries()) {
            const alt = input.alts[i];
            const child = await api.post(`/${userId}/media`, {
              image_url,
              is_carousel_item: 'true',
              ...(alt ? { alt_text: alt } : {}),
            });
            children.push(stringField(child, 'id'));
          }
          const carousel = await api.post(`/${userId}/media`, {
            media_type: 'CAROUSEL',
            children: children.join(','),
            caption: input.caption,
          });
          return stringField(carousel, 'id');
        },
        beforePublish: async () => {
          const res = await api.get(`/${userId}/content_publishing_limit`, {
            fields: 'quota_usage,config',
          });
          const usage = (
            res.data as { quota_usage?: number; config?: { quota_total?: number } }[]
          )?.[0];
          const total = usage?.config?.quota_total;
          if (
            typeof usage?.quota_usage === 'number' &&
            typeof total === 'number' &&
            usage.quota_usage >= total
          )
            throw new PublishStepError(LIMIT_REACHED);
        },
        publish: async (creation_id) =>
          stringField(await api.post(`/${userId}/media_publish`, { creation_id }), 'id'),
        permalink: async (id) =>
          stringField(await api.get(`/${id}`, { fields: 'permalink' }), 'permalink'),
        describe: (e) =>
          e.subcode === 2207042
            ? LIMIT_REACHED
            : e.subcode && IMAGE_FETCH_FAILED.includes(e.subcode)
              ? '인스타그램이 카드 이미지를 가져오지 못했습니다. 잠시 후 다시 시도하세요.'
              : null,
      });
    },
  };
}
