// يولّد أيقونات PNG من icons/icon.svg بمتصفح: شغّله ثم افتح http://localhost:3001
// (الصفحة ترسم الأيقونة على canvas وترسل الصور إلى هذا الخادم ليحفظها).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const svg = fs.readFileSync(path.join(dir, 'icon.svg'), 'utf8');
const SIZES = [['icon-192', 192, 0, false], ['icon-512', 512, 0, false], ['apple-touch-icon', 180, 0, true], ['icon-512-maskable', 512, 0.12, true]];
const page = `<!doctype html><body><p id=s>...</p><script>
(async () => {
  const img = new Image(); img.src = 'data:image/svg+xml;base64,' + btoa(${JSON.stringify(svg)}); await img.decode();
  for (const [name, size, pad, bg] of ${JSON.stringify(SIZES)}) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d');
    if (bg) { x.fillStyle = '#0f766e'; x.fillRect(0, 0, size, size); }
    const p = size * pad; x.drawImage(img, p, p, size - 2 * p, size - 2 * p);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    await fetch('/save/' + name, { method: 'POST', body: blob });
  }
  document.getElementById('s').textContent = 'done';
})();
</script>`;

const names = new Set(SIZES.map((s) => s[0]));
let saved = 0;
http.createServer(async (req, res) => {
  const m = /^\/save\/([\w-]+)$/.exec(req.url);
  if (req.method === 'POST' && m && names.has(m[1])) {
    const chunks = []; for await (const c of req) chunks.push(c);
    const buf = Buffer.concat(chunks);
    if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') { res.writeHead(400).end(); return; }
    fs.writeFileSync(path.join(dir, m[1] + '.png'), buf);
    console.log('saved', m[1] + '.png', buf.length, 'bytes');
    res.end('ok');
    if (++saved === SIZES.length) process.exit(0);
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' }).end(page);
}).listen(3001, '127.0.0.1', () => console.log('open http://localhost:3001'));
