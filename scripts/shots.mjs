// Dev helper: takes a batch of silent, off-screen screenshots. node scripts/shots.mjs name1 "hash1" name2 "hash2" ...
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const r = spawnSync(process.execPath, ['scripts/capture.mjs', `captures/${args[i]}.png`, args[i + 1], process.env.DELAY || '13000'], { encoding: 'utf8', timeout: 120000 });
  const errs = (r.stdout + r.stderr).split('\n').filter((l) => /error|Error/.test(l) && !/deprecated|GPU state invalid/.test(l));
  console.log(args[i], errs.length ? '\n  ' + errs.slice(0, 6).join('\n  ') : 'ok');
}
