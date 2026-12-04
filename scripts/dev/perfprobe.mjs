// Dev helper: silent frame-time probe round the cabin (see src/perfprobe.js). node scripts/dev/perfprobe.mjs ["extra&hash"]
import { spawnSync, spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';
const b = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'build'], { stdio: 'inherit', shell: true });
if (b.status) process.exit(b.status);
const hash = 'debug&perfprobe&day=3&h=17' + (process.argv[2] ? '&' + process.argv[2] : '');
const p = spawn(electron, ['.'], { env: { ...process.env, LQ_CAPTURE: path.resolve('captures/perfprobe.png'), LQ_HASH: hash, LQ_DELAY: '150000' } });
const onData = (d) => { for (const line of String(d).split('\n')) { const m = line.match(/\[PROBE\].*/); if (!m) continue; console.log(m[0]); if (m[0].includes('DONE')) p.kill(); } };
p.stdout.on('data', onData); p.stderr.on('data', onData);
