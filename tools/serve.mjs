/* Локальный сервер для разработки: npm start → http://localhost:8777 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 8777);

const MIME = {
 '.html': 'text/html; charset=utf-8',
 '.js': 'text/javascript; charset=utf-8',
 '.mjs': 'text/javascript; charset=utf-8',
 '.css': 'text/css; charset=utf-8',
 '.json': 'application/json; charset=utf-8',
 '.png': 'image/png',
 '.jpg': 'image/jpeg',
 '.svg': 'image/svg+xml',
 '.ico': 'image/x-icon'
};

http.createServer((req, res) => {
 const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
 const file = path.join(root, rel);
 if (!file.startsWith(root)) { res.writeHead(403); res.end('403'); return; }
 fs.readFile(file, (err, data) => {
  if (err) { res.writeHead(404, {'Content-Type': 'text/plain; charset=utf-8'}); res.end('404 — не найдено'); return; }
  res.writeHead(200, {'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream'});
  res.end(data);
 });
}).listen(port, () => {
 console.log(`⚔️  Маленькая война → http://localhost:${port}`);
});
