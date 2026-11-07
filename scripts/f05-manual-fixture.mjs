import { createServer } from 'node:http';

const host = '127.0.0.1';
const port = 43871;
const fixturePath = '/fixture/URL_PATH_PRIVATE_CANARY';

const fixture = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>F05 controlled signals</title>
  <meta name="generator" content="WordPress 6.7.1">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css">
  <script type="text/plain" src="https://cdn.usefathom.com/script.js" data-site="FATHOM_PRIVATE_CANARY"></script>
</head>
<body>
  <main>PAGE_TEXT_PRIVATE_CANARY — controlled local fixture, not a real WordPress site.</main>
  <div id="wpadminbar"></div>
  <label>Privacy test <input value="FORM_PRIVATE_CANARY"></label>
  <a href="/plain">Navigate to the plain page (invalidate report)</a>
</body>
</html>`;

const plain = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>F05 plain page</title></head>
<body><main>Plain controlled page, no recognized signatures.</main><a href="${fixturePath}?private=URL_QUERY_PRIVATE_CANARY">Back to fixture</a></body>
</html>`;

const server = createServer((request, response) => {
  const path = new URL(request.url ?? '/', `http://${host}:${port}`).pathname;
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'none'; script-src 'none'",
  );
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (path === fixturePath) {
    response.setHeader(
      'Set-Cookie',
      'wordpress_test_cookie=COOKIE_PRIVATE_CANARY; SameSite=Lax; Path=/',
    );
    response.end(fixture);
  } else if (path === '/plain') {
    response.end(plain);
  } else {
    response.writeHead(404);
    response.end('Fixture not found');
  }
});

server.on('error', (error) => {
  console.error(`F05 fixture could not listen on ${host}:${port}: ${error.message}`);
  process.exitCode = 1;
});
server.listen(port, host, () => {
  console.log(`F05 fixture: http://${host}:${port}${fixturePath}?private=URL_QUERY_PRIVATE_CANARY`);
  console.log(`Plain navigation target: http://${host}:${port}/plain`);
  console.log(
    'Keep this terminal open; press Ctrl+C when finished. No external scripts or styles are fetched.',
  );
});
