// Dev helper: node scripts/capture.mjs out.png "debug&poi=cabin&h=18" [delayMs]
import { spawn } from 'node:child_process';
import path from 'node:path';
import electron from 'electron';
const [out = 'captures/shot.png', hash = 'debug', delay = '12000'] = process.argv.slice(2);
const p = spawn(electron, ['.'], { stdio: 'inherit', env: { ...process.env, LQ_CAPTURE: path.resolve(out), LQ_HASH: hash, LQ_DELAY: delay } });
p.on('exit', (c) => process.exit(c ?? 0));
