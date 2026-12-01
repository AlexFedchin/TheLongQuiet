// Electron shell for The Long Quiet.
const { app, BrowserWindow, ipcMain, Menu } = require('electron');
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
  const dir = path.join(app.getPath('userData'), 'saves');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
};
const safeSlot = (slot) => String(slot).replace(/[^a-z0-9_-]/gi, '');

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
  const file = path.join(app.getPath('userData'), 'settings.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
});
ipcMain.handle('settings:write', (_e, data) => {
  fs.writeFileSync(path.join(app.getPath('userData'), 'settings.json'), JSON.stringify(data));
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
  const win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#0d0b10',
    title: 'The Long Quiet',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    ...(CAPTURE ? { x: -20000, y: -20000, skipTaskbar: true, focusable: false, frame: false, useContentSize: true } : {}),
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
    if (CAPTURE) { win.webContents.setAudioMuted(true); if (OFFSCREEN) { win.webContents.setFrameRate(60); return; } win.showInactive(); win.setPosition(-20000, -20000); return; }
    win.show();
    win.setFullScreen(true);
  });
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    hash: process.env.LQ_HASH || '',
  });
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
      if (message.startsWith('[TEST] DONE') || message.startsWith('[AUDIO] DONE')) {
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
