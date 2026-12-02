// Dev helper: one silent capture run that takes screenshots at exact times after the debug staging (hash param snaps).
// node scripts/dev/snaps.mjs <name> "<debug hash>" <ms,ms,...>  -> captures/<name>_<ms>.png
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
const [name, hash, times] = process.argv.slice(2);
const last = Math.max(...times.split(',').map(Number));
const dir = path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'The Long Quiet', 'logs');
const before = new Set(fs.existsSync(dir) ? fs.readdirSync(dir) : []);
spawnSync(process.execPath, ['scripts/capture.mjs', `captures/${name}_end.png`, `${hash}&snaps=${times}`, String(last + 16000)], { stdio: 'ignore', timeout: last + 90000 });
for (const f of fs.readdirSync(dir).filter((f) => !before.has(f) && /-snap\d+\.png$/.test(f))) {
  const ms = f.match(/snap(\d+)/)[1];
  fs.copyFileSync(path.join(dir, f), `captures/${name}_${ms}.png`);
  console.log(`captures/${name}_${ms}.png`);
}
