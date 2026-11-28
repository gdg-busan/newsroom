// E2E용 가짜 GitHub API. 앱의 `generate.yml` dispatch 요청을 받아 204로 답하고, 받은 postId를 `GET /calls`로 돌려준다.
// 실제 GitHub에 닿지 않게 `GITHUB_API_URL`을 이 서버로 준다(playwright.config.ts).
import { createServer } from 'node:http';

const calls = [];
createServer((req, res) => {
  if (req.method === 'POST' && req.url?.endsWith('/actions/workflows/generate.yml/dispatches')) {
    let body = '';
    req.on('data', (c) => {
      body += c;
    });
    req.on('end', () => {
      calls.push(JSON.parse(body).inputs?.postId ?? null);
      res.writeHead(204).end();
    });
    return;
  }
  if (req.method === 'GET' && req.url === '/calls') {
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(calls));
    return;
  }
  res.writeHead(req.url === '/' ? 200 : 404).end();
}).listen(Number(process.env.PORT ?? 3101), '127.0.0.1');
