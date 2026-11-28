import {
  type ClientDeps,
  defaultPublishLog,
  defaultSleep,
  graphApi,
  type PublishCall,
  runContainerFlow,
  stringField,
} from './graph.server';

/** 문서 권고: 컨테이너를 만들고 약 30초 뒤 게시한다. */
export const THREADS_PUBLISH_WAIT_MS = 30_000;

export function createThreadsClient({
  userId,
  token,
  fetch,
  sleep = defaultSleep,
  log = defaultPublishLog,
}: ClientDeps) {
  const api = graphApi('threads', token, fetch);
  return {
    /** 글만 있는 게시물. 링크 카드는 이런 게시물에서만 붙는다. */
    publishText(input: PublishCall & { text: string; link: string | null }) {
      return runContainerFlow({
        ...input,
        sleep,
        log,
        waitAfterCreateMs: THREADS_PUBLISH_WAIT_MS,
        status: async (id) => stringField(await api.get(`/${id}`, { fields: 'status' }), 'status'),
        create: async () =>
          stringField(
            await api.post(`/${userId}/threads`, {
              media_type: 'TEXT',
              text: input.text,
              ...(input.link ? { link_attachment: input.link } : {}),
            }),
            'id',
          ),
        publish: async (creation_id) =>
          stringField(await api.post(`/${userId}/threads_publish`, { creation_id }), 'id'),
        permalink: async (id) =>
          stringField(await api.get(`/${id}`, { fields: 'permalink' }), 'permalink'),
      });
    },
  };
}
