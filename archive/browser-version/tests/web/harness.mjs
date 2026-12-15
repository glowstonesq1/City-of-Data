// Shared helpers for browser playtests: static server over /docs + headless Chromium with software GL.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module';
const here = path.dirname(fileURLToPath(import.meta.url)); export const DOCS = path.resolve(here, '../../docs');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary' };
export function serve(port = 0) {
  return new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(DOCS, p); if (!f.startsWith(DOCS) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }); s.listen(port, '127.0.0.1', () => res({ server: s, url: `http://127.0.0.1:${s.address().port}/` })); });
}
export async function launch(opts = {}) {
  const require = createRequire(import.meta.url); let pw; try { pw = require('playwright'); } catch { pw = require(path.join(process.env.PW_ROOT || '', 'playwright')); }
  const { server, url } = await serve();
  const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await browser.newPage({ viewport: opts.viewport || { width: 1100, height: 650 }, hasTouch: !!opts.touch, isMobile: !!opts.touch, deviceScaleFactor: opts.dpr || 1 });   // touch:true = emulated phone/tablet (coarse pointer, touch events)
  const errors = []; page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); }); page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await page.goto(url + (opts.query ?? '?q=high'), { waitUntil: 'load' });   // fixed profile: the software renderer is slow and Auto would degrade it mid-test
  return { page, browser, server, url, errors, close: async () => { await browser.close(); server.close(); } };
}
export const sleep = ms => new Promise(r => setTimeout(r, ms));
