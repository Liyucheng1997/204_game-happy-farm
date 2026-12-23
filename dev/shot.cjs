/* 开发工具:无窗口截图 —— npx electron dev/shot.cjs <页面脚本.js> <输出目录> [宽] [高]
   页面脚本里可用:game、sim(秒)、shot(名字)、ui(名字,连界面一起截)、log(...) */
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..');
const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith('shot.cjs')) + 1);
const [script, outDir, W = '1600', H = '900'] = args;
setTimeout(() => { console.log('TIMEOUT'); app.exit(2); }, 75000);
app.setPath('userData', path.join(require('os').tmpdir(), 'hf-shot-userdata-' + process.pid));
app.commandLine.appendSwitch('lang', 'zh-CN');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.commandLine.appendSwitch('force-high-performance-gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(root, p), (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' }); r.end(d); });
});
app.whenReady().then(() => srv.listen(0, async () => {
  const win = new BrowserWindow({ width: +W, height: +H, useContentSize: true, show: false, webPreferences: { backgroundThrottling: false, contextIsolation: false, nodeIntegration: false, offscreen: false } });
  win.webContents.on('console-message', (e) => { const m = e.message || ''; if (e.level === 'error' || e.level === 'warning' || m.startsWith('>')) console.log(`[${e.level}]`, m.slice(0, 1800)); });
  await win.loadURL(`http://localhost:${srv.address().port}/index.html`);
  const run = (c) => win.webContents.executeJavaScript(c);
  for (let i = 0; i < 100 && !(await run('document.body.classList.contains("ready")')); i++) {
    const err = await run('document.getElementById("boot-error").textContent'); if (err) { console.log('BOOT ERROR', err); app.exit(1); return; }
    await new Promise((r) => setTimeout(r, 200));
  }
  await run(`window.__shots=[];window.log=(...a)=>console.log('> '+a.map(x=>typeof x==='string'?x:JSON.stringify(x)).join(' '));
    window.sim=(s,step=1/60)=>{for(let i=0;i<s/step;i++){game.fakeTime=(game.fakeTime||10)+step;game.tick(step);}};
    window.shot=async(n)=>{game.renderer.setAnimationLoop(null);sim(0.1);game.post.render(0.016);game.post.render(0.016);window.__shots.push([n,game.canvas.toDataURL('image/png')]);};
    window.ui=async(n)=>{game.renderer.setAnimationLoop(null);const iv=setInterval(()=>game.frame(performance.now()),25);await new Promise(r=>setTimeout(r,900));window.__ui=n;while(window.__ui)await new Promise(r=>setTimeout(r,30));clearInterval(iv);};
    window.wait=(ms)=>new Promise(r=>setTimeout(r,ms));document.getElementById('splash')?.remove();1`);
  fs.mkdirSync(outDir, { recursive: true });
  let done = false;
  let busy = false;
  const poll = setInterval(async () => { if (done || busy) return; busy = true; const n = await run('window.__ui||""'); if (n) { await win.webContents.capturePage(); await new Promise((r) => setTimeout(r, 120)); const img = await win.webContents.capturePage(); fs.writeFileSync(path.join(outDir, n + '.png'), img.toPNG()); await run('window.__ui=null;1'); console.log('ui', n); } busy = false; }, 120);
  try { const r = await run(`(async()=>{${fs.readFileSync(script, 'utf8')}\n})()`); if (r !== undefined) console.log('result', JSON.stringify(r)); } catch (e) { console.log('SCRIPT ERROR', e); }
  done = true; clearInterval(poll);
  const n = await run('window.__shots.length');
  for (let i = 0; i < n; i++) { const [name, url] = await run(`window.__shots[${i}]`); fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log('shot', name); }
  app.exit(0);
}));
