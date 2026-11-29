// Silent automated playthrough test: builds the game, runs all 5 days in a hidden, muted window.
import { spawnSync, spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import electron from 'electron';

const b = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['vite', 'build'], { stdio: 'inherit', shell: true });
if (b.status) process.exit(b.status);
fs.mkdirSync('captures', { recursive: true });
const p = spawn(electron, ['.'], { env: { ...process.env, LQ_CAPTURE: path.resolve('captures/autotest.png'), LQ_HASH: 'autotest', LQ_DELAY: '300000' } });
let failed = true;
const onData = (d) => {
  for (const line of String(d).split('\n')) {
    const m = line.match(/\[TEST\].*/);
    if (!m) continue;
    console.log(m[0]);
    if (m[0].includes('DONE')) failed = !m[0].includes('all passed');
  }
};
p.stdout.on('data', onData);
p.stderr.on('data', onData);
p.on('exit', () => process.exit(failed ? 1 : 0));
