import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const base = process.env.CENTRAL_BASE || '/';
const port = Number(process.env.PORT || 3000);
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png'
};

createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (!pathname.startsWith(base)) throw new Error('Unknown base');
    const relative = pathname.slice(base.length) || 'index.html';
    const path = resolve(root, relative);
    const allowed = /^(index\.html|sw\.js|manifest\.webmanifest|(?:assets|css|js)\/[^.][\w./-]*)$/;
    if (!path.startsWith(resolve(root) + sep) || !allowed.test(relative) || relative.includes('..')) {
      throw new Error('Unknown path');
    }
    const body = await readFile(path);
    response.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' });
    response.end(body);
  } catch {
    response.writeHead(404);
    response.end('Arquivo não encontrado');
  }
}).listen(port, '0.0.0.0', () => console.log('Minha Central em http://localhost:' + port + base));
