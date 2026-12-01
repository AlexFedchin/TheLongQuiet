// Session log: a detailed plain-text trace of a playthrough, for finding bugs afterwards.
// Electron writes it to %APPDATA%\The Long Quiet\logs\session-*.log (see electron/main.cjs); in a browser the last
// lines are kept in localStorage ('longquiet.log'). Summarise the newest log with `node scripts/dev/logs.mjs`.
//
// Line format:  +12:34.5  D2 09:14 toB      [CAT] message {json}
//   +mm:ss.s = real time since boot, D = story day, hh:mm = game clock, then the story phase.
// Categories: BOOT, STATE, STORY, OBJ, FLAG, NOTE, ACT (interaction), SAY (dialogue line), CHOICE, SAVE, LOAD,
// POS (every 5 s), PERF (every 15 s), WARN, ERROR, ANOM (automatic anomaly checks), MARK (F8 from the player).
const N = typeof window !== 'undefined' ? window.lqNative : null;
const T0 = performance.now();
let pending = [];
let ctxFn = null;
const ring = [];

const pad = (n, w = 2) => String(n).padStart(w, '0');
function stamp() {
  const s = (performance.now() - T0) / 1000;
  return `+${pad(Math.floor(s / 60))}:${pad(Math.floor(s % 60))}.${Math.floor((s % 1) * 10)}`;
}
function where() {
  if (!ctxFn) return '';
  try {
    const c = ctxFn();
    if (!c) return '';
    const h = c.hour ?? 0;
    return ` D${c.day} ${pad(Math.floor(h))}:${pad(Math.floor((h % 1) * 60))} ${String(c.phase || '-').padEnd(9)}`;
  } catch { return ''; }
}
function fmt(v) {
  if (v === undefined) return '';
  if (typeof v === 'string') return ' ' + v;
  try { return ' ' + JSON.stringify(v, (k, x) => (typeof x === 'number' ? Math.round(x * 100) / 100 : x)); } catch { return ' [unserialisable]'; }
}

export function log(cat, msg, data) {
  const line = `${stamp()}${where()} [${cat}] ${msg}${fmt(data)}`;
  pending.push(line);
  ring.push(line);
  if (ring.length > 400) ring.shift();
  if (cat === 'ERROR' || cat === 'MARK' || cat === 'ANOM') flush();
}

export function flush() {
  if (!pending.length) return;
  const text = pending.join('\n') + '\n';
  pending = [];
  if (N && N.appendLog) N.appendLog(text);
  else try { localStorage.setItem('longquiet.log', ring.join('\n')); } catch { /* storage full */ }
}

export function setLogContext(fn) { ctxFn = fn; }
export function recentLog(n = 60) { return ring.slice(-n); }

setInterval(flush, 1500);
addEventListener('beforeunload', () => { log('STATE', 'page unloading'); flush(); });

// errors from anywhere, plus console.error / console.warn (game warnings are rare; test chatter is skipped)
addEventListener('error', (e) => log('ERROR', `${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}:${e.colno}`, e.error && e.error.stack ? e.error.stack.split('\n').slice(0, 6).join(' | ') : undefined));
addEventListener('unhandledrejection', (e) => log('ERROR', 'unhandled promise rejection: ' + (e.reason && e.reason.stack ? e.reason.stack.split('\n').slice(0, 6).join(' | ') : String(e.reason))));
const cErr = console.error.bind(console), cWarn = console.warn.bind(console);
const argText = (a) => a.map((x) => (x instanceof Error ? (x.stack || x.message).split('\n').slice(0, 5).join(' | ') : typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch { return String(x); } })() : String(x))).join(' ');
console.error = (...a) => { log('ERROR', argText(a)); cErr(...a); };
console.warn = (...a) => { const t = argText(a); if (!/^\[(TEST|PERF|AUDIO|DBG|PICK|LIFE)\]/.test(t) && !/deprecated/i.test(t)) log('WARN', t); cWarn(...a); };

// One-time environment report: build, GPU, screen, settings.
export async function logBoot(renderer, settings) {
  let info = {};
  try { if (N && N.logInfo) info = await N.logInfo(); } catch { /* browser */ }
  const gl = renderer.getContext();
  let gpu = 'unknown';
  try { const ext = gl.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { /* no info */ }
  // eslint-disable-next-line no-undef
  const build = typeof __BUILD__ !== 'undefined' ? __BUILD__ : 'dev';
  log('BOOT', `The Long Quiet ${info.version || ''} build ${build}`, { electron: info.electron, chrome: info.chrome, os: info.platform, capture: info.capture, logFile: info.file });
  log('BOOT', 'display', { gpu, screen: `${screen.width}x${screen.height}`, window: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE) });
  log('BOOT', 'settings', settings);
}
