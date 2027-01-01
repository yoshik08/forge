// Serves dist/ with the exact headers from vercel.json, so browser checks run under the real security policy.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { extname, join, normalize } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream' };
export async function serve(port = 0, root = fileURLToPath(new URL('../dist/', import.meta.url))) {
  const rules = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8')).headers.map((r) => [new RegExp(`^${r.source}$`), r.headers]);
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const file = normalize(path === '/' ? '/index.html' : path);
    try {
      const body = await readFile(join(root, file));
      for (const [re, hs] of rules) if (re.test(path)) for (const h of hs) res.setHeader(h.key, h.value);
      res.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
      res.end(body);
    } catch { res.statusCode = 404; res.end('not found'); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  return { url: `http://localhost:${server.address().port}`, close: () => server.close() };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(4173)).url);
