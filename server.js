// Servidor estático mínimo para a experiência 3D da Residência Kiver.
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 4350;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const BLOCKED = new Set(['server.js', 'package.json', 'package-lock.json']);

http.createServer((req, res) => {
  // Só com KIVER_EXPORT=1 (sweethome/exportar.js): grava arquivos apenas em sweethome/mobilia, assets/modelo e assets/shots
  if (process.env.KIVER_EXPORT === '1' && req.method === 'POST' && req.url.startsWith('/__save?')) {
    const rel = new URL(req.url, 'http://x').searchParams.get('p') || '';
    const dest = path.join(ROOT, rel);
    const ok = /^(sweethome[\\/]mobilia|assets[\\/](modelo|shots))[\\/]/.test(path.relative(ROOT, dest)) && !rel.includes('..');
    if (!ok) { res.writeHead(403); return res.end('no'); }
    const chunks = []; req.on('data', (c) => chunks.push(c)); req.on('end', () => {
      fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, Buffer.concat(chunks));
      res.writeHead(200); res.end('ok ' + rel);
    }); return;
  }
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(ROOT, p);
  const rel = path.relative(ROOT, file);
  if (!file.startsWith(ROOT) || rel.startsWith('node_modules') || BLOCKED.has(rel)) { res.writeHead(404); return res.end('404'); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}).listen(PORT, () => console.log(`Residência Kiver 3D em http://localhost:${PORT}`));
