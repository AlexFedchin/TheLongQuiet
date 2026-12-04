// Electron shell for The Long Quiet.
const { app, BrowserWindow, ipcMain, Menu, screen } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('The Long Quiet');
// Keep GPU acceleration on even on blocklisted drivers (most integrated GPUs work fine).
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-gpu-rasterization');
const CAPTURE = !!process.env.LQ_CAPTURE;
// Linux/macOS window managers (Wayland especially) ignore off-screen positions, so capture mode there renders
// offscreen and never maps a window at all. Windows keeps the hidden off-screen window.
const OFFSCREEN = CAPTURE && process.platform !== 'win32';
if (CAPTURE) {
  // Silent, invisible dev captures: keep rendering while off-screen and never play sound.
  app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
  app.commandLine.appendSwitch('disable-renderer-backgrounding');
  app.commandLine.appendSwitch('mute-audio');
}

const savesDir = () => {
  // test/capture runs keep their own saves (the playthrough autosaves up to day 5 and round-trips slot 3)
  const dir = path.join(app.getPath('userData'), CAPTURE ? 'saves-capture' : 'saves');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const safeSlot = (slot) => String(slot).replace(/[^a-z0-9_-]/gi, '');

// ---------------------------------------------------------------- session log
// One plain-text file per run in <userData>/logs (session-YYYYMMDD-HHMMSS.log; test/capture runs: capture-*.log).
// The renderer streams its lines here (src/log.js); this side adds app, GPU and renderer-crash events.
// F8 in game drops a marker and saves a screenshot next to the log. Old files are pruned (keeps the newest 20).
const LOG = (() => {
  const dir = () => path.join(app.getPath('userData'), 'logs');
  let file = null, base = null;
  const pad = (n) => String(n).padStart(2, '0');
  const open = () => {
    if (file) return file;
    fs.mkdirSync(dir(), { recursive: true });
    const d = new Date();
    base = `${CAPTURE ? 'capture' : 'session'}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    file = path.join(dir(), base + '.log');
    try {
      const old = fs.readdirSync(dir()).filter((f) => /\.(log|png)$/.test(f)).sort();
      // prune per kind, so test runs never push the player's own session logs out
      const logs = old.filter((f) => f.endsWith('.log') && f.startsWith(CAPTURE ? 'capture-' : 'session-'));
      for (const f of logs.slice(0, Math.max(0, logs.length - (CAPTURE ? 5 : 20)))) {
        const stem = f.replace(/\.log$/, '');
        for (const g of old) if (g.startsWith(stem)) fs.rmSync(path.join(dir(), g), { force: true });
      }
    } catch { /* pruning is best effort */ }
    return file;
  };
  const write = (text) => { try { fs.appendFileSync(open(), text.endsWith('\n') ? text : text + '\n'); } catch { /* never let logging crash the game */ } };
  const main = (msg) => write(`${new Date().toISOString().slice(11, 23)} [MAIN] ${msg}`);
  return { open, write, main, dir, get base() { open(); return base; } };
})();
ipcMain.on('log:append', (_e, text) => LOG.write(String(text)));
ipcMain.handle('log:shot', async (e, tag) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return null;
  const img = await w.webContents.capturePage();
  const name = `${LOG.base}-${String(tag).replace(/[^a-z0-9_-]/gi, '')}.png`;
  fs.writeFileSync(path.join(LOG.dir(), name), img.toPNG());
  return name;
});
// video recording (debug rec=...): one PNG per frame into $LQ_REC_DIR (scripts/dev/video.mjs sets it)
ipcMain.handle('rec:frame', async (e, n) => {
  const w = BrowserWindow.fromWebContents(e.sender), dir = process.env.LQ_REC_DIR;
  if (!w || !dir) return null;
  const img = await w.webContents.capturePage();
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `f${String(n).padStart(5, '0')}.png`), img.toPNG());
  return n;
});
ipcMain.handle('log:info', () => ({ file: LOG.open(), version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, platform: `${process.platform} ${require('os').release()} ${process.arch}`, capture: CAPTURE }));
app.on('child-process-gone', (_e, d) => LOG.main(`child process gone: ${d.type} reason=${d.reason} exit=${d.exitCode}`));
process.on('uncaughtException', (err) => LOG.main('uncaught exception in main: ' + (err && err.stack ? err.stack : err)));

ipcMain.handle('saves:list', () => {
  const dir = savesDir();
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        return { slot: f.replace(/\.json$/, ''), meta: data.meta || null };
      } catch { return null; }
    })
    .filter(Boolean);
});
ipcMain.handle('saves:write', (_e, slot, data) => {
  const file = path.join(savesDir(), safeSlot(slot) + '.json');
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
  return true;
});
ipcMain.handle('saves:read', (_e, slot) => {
  const file = path.join(savesDir(), safeSlot(slot) + '.json');
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
});
ipcMain.handle('saves:delete', (_e, slot) => {
  const file = path.join(savesDir(), safeSlot(slot) + '.json');
  if (fs.existsSync(file)) fs.unlinkSync(file);
  return true;
});
ipcMain.handle('settings:read', () => {
  const file = path.join(app.getPath('userData'), CAPTURE ? 'settings-capture.json' : 'settings.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
});
ipcMain.handle('settings:write', (_e, data) => {
  fs.writeFileSync(path.join(app.getPath('userData'), CAPTURE ? 'settings-capture.json' : 'settings.json'), JSON.stringify(data));
  return true;
});
ipcMain.on('app:quit', () => app.quit());
ipcMain.on('app:fullscreen', (e, on) => {
  if (CAPTURE) return;
  const w = BrowserWindow.fromWebContents(e.sender);
  if (w) w.setFullScreen(!!on);
});

function createWindow() {
  Menu.setApplicationMenu(null);
  // Play: open fullscreen at the monitor's size from the very first frame. (Opening at 1600x900 and going fullscreen
  // after show left the first frames, rendered while the world builds, in the top-left corner of a big monitor.)
  // Capture: 1600x900, or LQ_SIZE=WxH (e.g. 2560x1440 for key art).
  const disp = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds;
  const [cw, ch] = (process.env.LQ_SIZE || '1600x900').split('x').map(Number);
  const win = new BrowserWindow({
    ...(CAPTURE ? { width: cw, height: ch } : { x: disp.x, y: disp.y, width: disp.width, height: disp.height, fullscreen: true }),
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0d0b10',
    title: 'The Long Quiet',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    ...(CAPTURE ? { x: -20000, y: -20000, skipTaskbar: true, focusable: false, frame: false, useContentSize: true, enableLargerThanScreen: true } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      autoplayPolicy: 'no-user-gesture-required',
      ...(OFFSCREEN ? { offscreen: true } : {}),
    },
  });
  win.once('ready-to-show', () => {
    if (CAPTURE) { win.webContents.setAudioMuted(true); if (OFFSCREEN) { win.webContents.setFrameRate(60); return; } win.showInactive(); win.setPosition(-20000, -20000); if (process.env.LQ_SIZE) win.setContentSize(cw, ch); return; }
    win.show();
    if (!win.isFullScreen()) win.setFullScreen(true);
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    hash: process.env.LQ_HASH || '',
  });
  LOG.main(`app ${app.getVersion()} start, electron ${process.versions.electron}, ${process.platform} ${require('os').release()}${CAPTURE ? ' (capture mode)' : ''}`);
  win.webContents.on('render-process-gone', (_e, d) => LOG.main(`RENDERER GONE reason=${d.reason} exit=${d.exitCode}`));
  win.webContents.on('unresponsive', () => LOG.main('RENDERER UNRESPONSIVE (frozen for several seconds)'));
  win.webContents.on('responsive', () => LOG.main('renderer responsive again'));
  win.webContents.on('did-fail-load', (_e, code, desc) => LOG.main(`load failed ${code} ${desc}`));
  win.on('enter-full-screen', () => LOG.main('window fullscreen'));
  win.on('leave-full-screen', () => LOG.main('window windowed'));
  win.on('blur', () => LOG.main('window lost focus'));
  win.on('focus', () => LOG.main('window focused'));
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
    // Chromium uses Esc to release the mouse (and swallows the key while doing it), and refuses to grab it again from
    // an Esc press. The game handles Esc itself: the key is re-sent to the page as a user gesture, so closing a note,
    // the map or the pause menu can take the mouse back straight away.
    if (input.key === 'Escape' && input.type === 'keyDown') {
      e.preventDefault();
      win.webContents.executeJavaScript(`window.__lqEsc && window.__lqEsc(${input.isAutoRepeat ? 'true' : 'false'})`, true).catch(() => {});
    }
  });

  // Developer capture mode: LQ_CAPTURE=out.png LQ_HASH="debug&x=..&z=.." npm run electron
  if (process.env.LQ_CAPTURE) {
    const delay = Number(process.env.LQ_DELAY || 9000);
    setTimeout(async () => {
      const img = await win.webContents.capturePage();
      fs.writeFileSync(process.env.LQ_CAPTURE, img.toPNG());
      app.quit();
    }, delay);
    win.webContents.on('console-message', (e) => {
      const level = e.level, message = String(e.message);
      if (level === 'warning' || level === 'error') console.log('[renderer]', message);
      if (message.startsWith('[TEST] DONE') || message.startsWith('[AUDIO] DONE') || message.startsWith('[REC] DONE')) {
        setTimeout(async () => {
          const img = await win.webContents.capturePage();
          fs.writeFileSync(process.env.LQ_CAPTURE, img.toPNG());
          app.quit();
        }, 500);
      }
    });
  }
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => LOG.main('app quit'));
