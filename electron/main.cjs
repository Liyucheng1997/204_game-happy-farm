/* ============================================================
   Electron 主进程:窗口 / 自定义协议 / 存档文件 / Steamworks
   开发运行:  npm start          (无 Steam 客户端时自动降级)
   ============================================================ */
const { app, BrowserWindow, protocol, ipcMain, Menu, shell, globalShortcut, dialog } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('HappyFarmLife');
if (process.argv.includes('--smoke')) app.setPath('userData', require('path').join(require('os').tmpdir(), 'hf-smoke-userdata'));
const ROOT = path.join(__dirname, '..');
const isDev = !app.isPackaged;
const SMOKE = process.argv.includes('--smoke');           // 自检模式:加载后自动退出并输出结果

/* ---------- Steamworks(可选) ---------- */
let steam = null;
let steamName = null;
function initSteam() {
  try {
    const steamworks = require('steamworks.js');
    // 正式发布后,把 steam/steam_appid.txt 的 AppID 换成你的;开发期使用 480(Spacewar)
    let appId = 480;
    try { appId = parseInt(fs.readFileSync(path.join(ROOT, 'steam_appid.txt'), 'utf8').trim(), 10) || 480; } catch (e) {}
    steam = steamworks.init(appId);
    steamName = steam.localplayer.getName();
    try { steamworks.electronEnableSteamOverlay(); } catch (e) {}
    console.log('[steam] initialized as', steamName);
  } catch (e) {
    steam = null;
    console.log('[steam] not available:', e.message.split('\n')[0]);
  }
}
// Steam 覆盖层需要这两个开关
app.commandLine.appendSwitch('in-process-gpu');
app.commandLine.appendSwitch('disable-direct-composition');
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

/* ---------- 自定义协议 app://game/ —— 让 ES 模块在离线包里也能正常加载 ---------- */
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg' };
function registerAppProtocol() {
  protocol.handle('app', (req) => {
    try {
      const u = new URL(req.url);
      let p = decodeURIComponent(u.pathname);
      if (p === '/' || p === '') p = '/index.html';
      const file = path.normalize(path.join(ROOT, p));
      if (!file.startsWith(ROOT)) return new Response('forbidden', { status: 403 });
      const data = fs.readFileSync(file);
      return new Response(data, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' } });
    } catch (e) {
      return new Response('not found', { status: 404 });
    }
  });
}

/* ---------- 存档(userData/savegame.json,可配置 Steam 云同步) ---------- */
const saveDir = () => app.getPath('userData');
const savePath = () => path.join(saveDir(), 'savegame.json');
function atomicWrite(file, text) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  if (fs.existsSync(file)) { try { fs.copyFileSync(file, file + '.bak'); } catch (e) {} }
  fs.renameSync(tmp, file);
}
ipcMain.handle('save:write', (e, json) => { try { fs.mkdirSync(saveDir(), { recursive: true }); atomicWrite(savePath(), json); return true; } catch (err) { console.error(err); return false; } });
ipcMain.handle('save:read', () => {
  for (const f of [savePath(), savePath() + '.bak']) { try { if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8'); } catch (e) {} }
  return null;
});
ipcMain.handle('save:delete', () => { for (const f of [savePath(), savePath() + '.bak']) { try { fs.unlinkSync(f); } catch (e) {} } return true; });
ipcMain.on('app:quit', () => app.quit());
ipcMain.on('app:fullscreen', () => { const w = BrowserWindow.getFocusedWindow(); if (w) w.setFullScreen(!w.isFullScreen()); });
ipcMain.handle('shot:save', (e, dataUrl) => {
  try {
    const dir = path.join(app.getPath('pictures'), 'HappyFarmLife');
    fs.mkdirSync(dir, { recursive: true });
    const name = `farm-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    fs.writeFileSync(path.join(dir, name), Buffer.from(dataUrl.split(',')[1], 'base64'));
    return path.join(dir, name);
  } catch (err) { console.error(err); return null; }
});
ipcMain.on('steam:unlock', (e, name) => { try { steam?.achievement.activate(name); } catch (err) {} });
ipcMain.handle('steam:info', () => ({ available: !!steam, name: steamName }));

/* ---------- 窗口 ---------- */
let win = null;
function createWindow() {
  const cfgFile = path.join(saveDir(), 'window.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8')); } catch (e) {}
  win = new BrowserWindow({
    width: cfg.width || 1600, height: cfg.height || 900, minWidth: 960, minHeight: 540,
    fullscreen: !!cfg.fullscreen && !SMOKE, backgroundColor: '#9ec8e8', title: '开心农场 · Happy Farm Life',
    autoHideMenuBar: true, show: !SMOKE,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, sandbox: false },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://game/index.html');
  win.on('close', () => {
    try { fs.mkdirSync(saveDir(), { recursive: true }); const b = win.getNormalBounds(); fs.writeFileSync(cfgFile, JSON.stringify({ width: b.width, height: b.height, fullscreen: win.isFullScreen() })); } catch (e) {}
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('console-message', (e, level, msg) => { if (SMOKE || isDev) console.log(`[renderer:${level}]`, msg); });
  if (SMOKE) {
    win.webContents.on('did-finish-load', () => {
      setTimeout(async () => {
        let failed = false;
        try {
          const r = await win.webContents.executeJavaScript('JSON.stringify({ready: document.body.classList.contains("ready"), err: document.getElementById("boot-error").textContent, gl: !!document.getElementById("game").getContext})');
          console.log('[smoke]', r);
          const boot = JSON.parse(r);
          if (!boot.ready || boot.err || !boot.gl) throw new Error('game did not boot');
          const r2 = await win.webContents.executeJavaScript(`(async () => {
            game.ui.title.creator();
            const name = document.querySelector('#cn-name');
            name.value = 'SmokeFarm';
            name.dispatchEvent(new Event('input', { bubbles: true }));
            game.ui.modalStack.at(-1).panel.querySelector('.panel-foot button').click();
            for (let i = 0; i < 20 && game.state !== 'play'; i++) await new Promise(resolve => setTimeout(resolve, 100));
            if (game.state !== 'play') throw new Error('new game button did not start the farm');
            await game.save();
            const j = await window.electronAPI.loadGame();
            const d = JSON.parse(j);
            for (let i = 0; i < 120; i++) game.tick(1 / 60);
            game.ui.title.creator(true);
            document.querySelectorAll('#sw-skin .sw')[3].click();
            game.ui.modalStack.at(-1).close();
            if (game.player.farmer.look.skin !== 1) throw new Error('cancel changed the farmer');
            game.ui.title.creator(true);
            document.querySelectorAll('#sw-skin .sw')[3].click();
            document.querySelectorAll('#sw-outfit .sw')[2].click();
            game.ui.modalStack.at(-1).panel.querySelector('.panel-foot button').click();
            let edited;
            for (let i = 0; i < 20; i++) {
              edited = JSON.parse(await window.electronAPI.loadGame());
              if (edited.player.look.skin === 3 && edited.player.look.outfit === 2) break;
              await new Promise(resolve => setTimeout(resolve, 100));
            }
            if (edited.player.look.skin !== 3 || edited.player.look.outfit !== 2 || game.player.farmer.look.skin !== 3) throw new Error('edited look was not applied and saved');
            // 2.0:载具、村民订单、四季、巨型作物、拍照模式,以及样板农场不得覆盖存档
            const ok = (c, m) => { if (!c) throw new Error(m); };
            const tick = (s) => { for (let i = 0; i < s * 30; i++) game.tick(1 / 30); };
            const { P } = await import('./src/game/state.js');
            P.level = 20; P.coins = 100000;
            ok(game.vehicles.buy('tractor').ok && game.vehicles.buy('balloon').ok, 'vehicle purchase failed');
            game.vehicles.enter('tractor'); game.selectTool('hoe');
            const x0 = game.vehicles.list.tractor.x, z0 = game.vehicles.list.tractor.z, soil0 = game.world.soil.reduce((a, b) => a + b, 0);
            for (const k of ['w', 'a', 's', 'd']) { game.controls.keys.add(k); tick(1.2); game.controls.keys.delete(k); }
            ok(game.world.soil.reduce((a, b) => a + b, 0) > soil0, 'tractor did not till');
            game.vehicles.exit(true);
            game.vehicles.enter('balloon'); game.controls.keys.add(' '); tick(3); game.controls.keys.clear();
            ok(game.vehicles.list.balloon.y > 4, 'balloon did not rise'); game.vehicles.toggle(); tick(40); ok(!game.vehicles.riding, 'balloon did not land');
            const v = game.visitors.spawn('mei'); game.visitors.accept(v); const o = P.orders[0];
            for (let i = 0; i < o.n; i++) P.discover(o.cat, o.id);
            ok(P.orders.length === 0 && P.stats.orders === 1, 'order did not complete');
            game.nextSeason(); tick(12); ok(game.seasons.name === 'summer', 'season did not change');
            game.photo.enter(); tick(0.5); game.post.render(0.016); game.photo.exit();
            await game.save();
            const full = JSON.parse(await window.electronAPI.loadGame());
            ok(full.player.vehicles.tractor && full.player.friends.mei, 'new fields were not saved');
            await game.startTour(); tick(1); await game.save();
            ok(JSON.parse(await window.electronAPI.loadGame()).player.farmName === 'SmokeFarm', 'show farm overwrote the save');
            await game.continueGame(); ok(P.vehicles.tractor && P.farmName === 'SmokeFarm' && game.vehicles.list.tractor, 'reload lost vehicles');
            return JSON.stringify({ savedName: d.player.farmName, entities: d.world.entities.length, bytes: j.length, state: game.state, editedLook: edited.player.look, vehicles: Object.keys(P.vehicles), season: game.seasons.name });
          })()`);
          console.log('[smoke-save]', r2);
        } catch (e) { failed = true; console.error('[smoke] fail', e); }
        app.exit(failed ? 1 : 0);
      }, 5000);
    });
  }
}

app.whenReady().then(() => {
  initSteam();
  registerAppProtocol();
  createWindow();
  globalShortcut.register('F11', () => { if (win) win.setFullScreen(!win.isFullScreen()); });
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());
