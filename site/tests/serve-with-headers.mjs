// Static server for dist/ that answers the way GitHub Pages does (path, redirects,
// 404s, and response headers) — so the Playwright harness exercises the site under
// production conditions. §15
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, '..', 'dist');
const PORT = Number(process.env.PORT || 4321);
// The project page's path on michalaferber.github.io. Written out rather than read
// from astro.config.mjs: GitHub sets it from the repository's name, so a build with
// the wrong `base` has to fail here the way it would there.
const BASE = '/tomatick2';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

// What GitHub Pages sends, read from michalaferber.github.io on 2026-12-19. It sends
// no security headers and no way to add any, so a page here has only the policy in
// its own <meta> tags.
const GITHUB_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Cache-Control': 'max-age=600',
};

// Resolve a path the way GitHub Pages does: a directory without its slash is a
// redirect, and /page also finds page.html. `p` is relative to the base path.
async function resolvePath(p) {
  const file = join(dist, normalize(p));
  try {
    if (!(await stat(file)).isDirectory()) return { file };
    return p.endsWith('/') ? { file: join(file, 'index.html') } : { redirect: `${BASE}${p}/` };
  } catch {
    return { file: `${file}.html` };
  }
}

const server = createServer(async (req, res) => {
  const url = decodeURIComponent((req.url || '/').split('?')[0]);
  const send = (status, body, type) => {
    res.writeHead(status, { ...GITHUB_HEADERS, 'Content-Type': type });
    res.end(body);
  };
  // Outside the base path is the rest of michalaferber.github.io, not this site.
  if (url !== BASE && !url.startsWith(`${BASE}/`)) {
    return send(404, 'Outside the project page', 'text/plain');
  }
  const { file, redirect } = await resolvePath(url.slice(BASE.length));
  if (redirect) {
    res.writeHead(301, { Location: redirect });
    return res.end();
  }
  try {
    const body = await readFile(file);
    send(200, body, TYPES[extname(file)] || 'application/octet-stream');
  } catch {
    send(404, await readFile(join(dist, '404.html')), TYPES['.html']);
  }
});

server.listen(PORT, () => {
  console.log(`serving dist/ as GitHub Pages would on http://localhost:${PORT}${BASE}/`);
});
