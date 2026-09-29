// 极简静态服务器(开发用,禁用缓存):node tools/serve.js [端口]
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const port = +process.argv[2] || 8193;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
};
http.createServer((req, res) => {
  // 开发工具:POST /__save?path=docs/x.png  (仅允许写入 docs/ build/ 目录)
  if (req.method === 'POST' && req.url.startsWith('/__save')) {
    const q = new URL(req.url, 'http://x').searchParams.get('path') || '';
    const target = path.normalize(path.join(root, q));
    if (!/^(docs|build)[\\/]/.test(q) || !target.startsWith(root)) { res.writeHead(403); return res.end('forbidden'); }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        let buf = Buffer.concat(chunks);
        const txt = buf.toString('utf8');
        if (txt.startsWith('data:')) buf = Buffer.from(txt.split(',')[1], 'base64');
        fs.writeFileSync(target, buf);
        res.writeHead(200); res.end('ok ' + buf.length);
      } catch (e) { res.writeHead(500); res.end(String(e)); }
    });
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.normalize(path.join(root, p));
  if (!file.startsWith(root)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  });
}).listen(port, () => console.log(`http://localhost:${port}`));
