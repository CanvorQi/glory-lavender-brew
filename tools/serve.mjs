// Local test server. Usage: node serve.mjs [port] [--open]
// Falls back to other ports when the wanted one is taken; --open starts the browser.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary', '.png': 'image/png', '.jpg': 'image/jpeg', '.ttf': 'font/ttf' };
const wanted = +process.argv.slice(2).find(a => /^\d+$/.test(a)) || 8080;
const ports = [wanted, 8181, 8282, 8383, 5510, 3210, 0]; // 0 = any free port

const server = http.createServer((q, r) => {
  if (q.url === '/__root') { r.end(encodeURIComponent(root)); return; }
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (f !== root && !f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { r.writeHead(404).end('not found'); return; }
  r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(f).pipe(r);
});
const show = port => {
  const url = `http://localhost:${port}`;
  console.log(url);
  if (process.argv.includes('--open') && process.platform === 'win32') spawn('cmd', ['/c', 'start', '', url], { stdio: 'ignore', windowsHide: true });
};
/** Is this very game already being served there? */
const isOurs = async port => {
  try { return await (await fetch(`http://127.0.0.1:${port}/__root`, { signal: AbortSignal.timeout(1000) })).text() === encodeURIComponent(root); } catch { return false; }
};
let i = 0;
const next = () => server.listen(ports[i], '127.0.0.1');
server.on('listening', () => show(server.address().port));
server.on('error', async e => {
  if (!['EADDRINUSE', 'EACCES'].includes(e.code)) throw e;
  if (await isOurs(ports[i])) { console.log('Already running.'); show(ports[i]); return; }
  console.log(`Port ${ports[i]} is not available, trying another one.`);
  i++;
  next();
});
next();
