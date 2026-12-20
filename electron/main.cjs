const { app, BrowserWindow, ipcMain, protocol, shell } = require('electron');
const fs = require('node:fs/promises'), path = require('node:path');

const dist = path.join(__dirname, '..', 'dist');
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff' };
let win = null;
const file = () => path.join(app.getPath('userData'), 'library.json');

// Written to a second file first, so a crash can never leave half a library. The previous version is kept as .bak
async function save(text, aside) {
  const f = file();
  if (aside) return fs.writeFile(f + '.unreadable', text);
  await fs.writeFile(f + '.tmp', text);
  await fs.copyFile(f, f + '.bak').catch(() => {});
  await fs.rename(f + '.tmp', f);
}
let queue = Promise.resolve();
const ours = e => new URL(e.senderFrame.url).protocol === 'app:';
ipcMain.handle('load', e => ours(e) ? fs.readFile(file(), 'utf8').catch(err => { if (err.code === 'ENOENT') return null; throw err; }) : null);
ipcMain.handle('save', (e, text, aside) => { if (!ours(e)) return; const p = queue.then(() => save(text, aside)); queue = p.catch(() => {}); return p; });

// The site's host only answers browsers, so account requests run inside a page of the site, in a window nobody sees.
const SITE = (!app.isPackaged && process.env.ANIVAULT_SITE) || 'https://anivalut.free.nf';
let bridge = null, idle = null;
const closeBridge = () => { if (bridge && !bridge.isDestroyed()) bridge.destroy(); bridge = null; };
async function openBridge() {
  if (!win) throw new Error('closing'); // never open a new window while the app closes
  if (bridge && !bridge.isDestroyed()) return bridge;
  const b = bridge = new BrowserWindow({ show: false, webPreferences: { partition: 'persist:site', contextIsolation: true, sandbox: true, nodeIntegration: false } });
  b.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // The host answers a missing page with a redirect that gets stored. A stored one would hide the real page for good,
  // so every try asks the live site: the store is emptied, the address is new, and the second try also forgets the cookies.
  for (let go = 0; go < 3; go++) {
    if (go === 1) await b.webContents.session.clearStorageData().catch(() => {});
    await b.webContents.session.clearCache().catch(() => {});
    if (!win || b.isDestroyed()) break;
    b.loadURL(`${SITE}/bridge.html?t=${Date.now()}`).catch(() => {});
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, 250));
      if (!win || b.isDestroyed()) break;
      const at = b.webContents.getURL();
      if (at.startsWith(SITE + '/bridge.html')) { if (await b.webContents.executeJavaScript("document.documentElement.dataset.page === 'anivault-bridge'").catch(() => false)) return b; }
      else if (at && !b.webContents.isLoading()) break; // sent somewhere else, such as the host's error page
    }
    if (!win || b.isDestroyed()) break;
  }
  closeBridge(); throw new Error('site unreachable');
}
async function remote(action, body) {
  clearTimeout(idle);
  try {
    for (let again = false; ; again = true) {
      const b = await openBridge();
      const r = await b.webContents.executeJavaScript(`fetch('/api/index.php?a=${action}', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: ${JSON.stringify(body)}, signal: AbortSignal.timeout(25000) }).then(async r => ({ status: r.status, text: await r.text() }), () => null)`);
      if (r && r.text.trimStart().startsWith('{')) return r;
      closeBridge(); // the host wants to check the browser again
      if (again) throw new Error('site unreachable');
    }
  } finally { idle = setTimeout(closeBridge, 60000); }
}
let calls = Promise.resolve();
ipcMain.handle('remote', (e, action, body) => {
  if (!ours(e) || !/^[a-z]+$/.test(action)) throw new Error('refused');
  const p = calls.then(() => remote(action, body)); calls = p.catch(() => {}); return p;
});
const bar = dark => ({ color: dark ? '#131315' : '#FFFFFF', symbolColor: dark ? '#F6F4F4' : '#131315', height: 32 });
ipcMain.on('titlebar', (e, dark) => { if (ours(e) && win) { win.setTitleBarOverlay(bar(dark)); win.setBackgroundColor(bar(dark).color); } });

function create() {
  win = new BrowserWindow({ width: 1280, height: 820, minWidth: 400, minHeight: 600, title: 'AniVault', backgroundColor: '#131315', icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    titleBarStyle: 'hidden', titleBarOverlay: bar(true), webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false } });
  win.removeMenu();
  win.on('closed', () => { win = null; clearTimeout(idle); closeBridge(); });
  const out = url => { if (/^https:\/\/(anilist\.co|www\.imdb\.com|www\.omdbapi\.com)\//.test(url)) void shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { out(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://anivault/')) { e.preventDefault(); out(url); } });
  void win.loadURL('app://anivault/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.setAppUserModelId('com.anivault.app');
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    protocol.handle('app', req => {
      const p = path.normalize(path.join(dist, decodeURIComponent(new URL(req.url).pathname)));
      if (!p.startsWith(dist + path.sep)) return new Response('Not found', { status: 404 });
      return fs.readFile(p).then(d => new Response(d, { headers: { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' } }), () => new Response('Not found', { status: 404 }));
    });
    create();
  });
  // Give up the single-instance lock first: on some PCs the process lingers after its window is gone,
  // and opening the app again in that time would do nothing.
  app.on('window-all-closed', () => { void queue.finally(() => { app.releaseSingleInstanceLock(); app.quit(); }); });
}
