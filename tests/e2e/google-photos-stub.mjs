// E2E용 가짜 구글 포토. 짧은 링크(302) → 공유 페이지(가짜 축소본) → 사진 주소를 한 서버가 흉내 낸다.
// 앱은 `GOOGLE_PHOTOS_TEST_ORIGIN`을 이 서버로 받는다(playwright.config.ts). id·주소는 모두 가짜다.
import { createServer } from 'node:http';
import sharp from 'sharp';

const port = Number(process.env.PORT ?? 3104);
const origin = `http://127.0.0.1:${port}`;
const jpeg = (width, height) =>
  sharp({ create: { width, height, channels: 3, background: '#8a8f98' } })
    .jpeg()
    .toBuffer();
const full = await jpeg(1080, 1350);
const thumb = await jpeg(300, 375);

// 사진 2는 사진 주소가 동영상을 돌려준다(명세 §8-2).
const ids = ['fake-photo-1', 'fake-photo-2', 'fake-photo-3'];
const items = ids.map((id, i) => [
  id,
  [`${origin}/pw/FAKE${i + 1}`, 1080, 1350],
  0,
  `fake-dedup-${i + 1}`,
]);
const page = (data) =>
  `<!doctype html><html><body><script>AF_initDataCallback({key: 'ds:1', hash: '2', data:${JSON.stringify(data)}, sideChannel: {}});</script></body></html>`;

createServer((req, res) => {
  const url = req.url ?? '/';
  if (url === '/fake-album') return res.writeHead(302, { Location: '/share/FAKE?key=fake' }).end();
  if (url === '/broken-album') return res.writeHead(302, { Location: '/share/BROKEN' }).end();
  if (url.startsWith('/share/FAKE'))
    return res.writeHead(200, { 'Content-Type': 'text/html' }).end(page([null, items, '']));
  if (url.startsWith('/share/BROKEN'))
    return res
      .writeHead(200, { 'Content-Type': 'text/html' })
      .end('<!doctype html><p>구조가 바뀐 가짜 페이지</p>');
  const photo = url.match(/^\/pw\/FAKE(\d)=(w300|w1080)/);
  if (photo) {
    if (photo[1] === '2' && photo[2] === 'w1080')
      return res.writeHead(200, { 'Content-Type': 'video/mp4' }).end(Buffer.from('fake-video'));
    return res
      .writeHead(200, { 'Content-Type': 'image/jpeg' })
      .end(photo[2] === 'w300' ? thumb : full);
  }
  res.writeHead(url === '/' ? 200 : 404).end();
}).listen(port, '127.0.0.1');
