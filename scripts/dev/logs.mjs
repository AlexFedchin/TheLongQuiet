// Summarise a playthrough's session log (written by src/log.js + electron/main.cjs).
//   node scripts/dev/logs.mjs                 newest player session (session-*.log)
//   node scripts/dev/logs.mjs --list          list all logs
//   node scripts/dev/logs.mjs <file|name> [--full] [--tail N] [--grep REGEX]
// Prints: build/GPU, time played per day, story path, problems (ERROR/ANOM/WARN/MARK with context), perf summary.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const dir = path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'The Long Quiet', 'logs');
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.log')).sort() : [];
if (args.includes('--list')) { for (const f of files) console.log(f, (fs.statSync(path.join(dir, f)).size / 1024).toFixed(0) + ' KB'); process.exit(0); }
const pick = args.find((a) => !a.startsWith('--') && a !== opt('--tail') && a !== opt('--grep'));
const file = pick ? (fs.existsSync(pick) ? pick : path.join(dir, files.filter((f) => f.includes(pick)).pop() || pick)) : path.join(dir, files.filter((f) => f.startsWith('session-')).pop() || files.pop() || '');
if (!file || !fs.existsSync(file)) { console.log('No log found in', dir); process.exit(1); }
const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
console.log('Log:', file, `(${lines.length} lines)`);

if (opt('--grep')) { const re = new RegExp(opt('--grep'), 'i'); for (const l of lines) if (re.test(l)) console.log(l); process.exit(0); }
if (args.includes('--full')) { console.log(lines.join('\n')); process.exit(0); }
if (opt('--tail')) { console.log(lines.slice(-Number(opt('--tail'))).join('\n')); process.exit(0); }

const cat = (l) => (l.match(/\[([A-Z]+)\]/) || [])[1];
const show = (title, arr) => { if (!arr.length) return; console.log('\n== ' + title); for (const l of arr) console.log('  ' + l); };
show('Boot', lines.filter((l) => cat(l) === 'BOOT' || l.includes('[MAIN] app')));
show('Story path', lines.filter((l) => /\[(STORY|OBJ|SAVE|LOAD)\]/.test(l) || /\[STATE\] (new game|quit|game finished|pause)/.test(l)));
// problems, each with the 6 lines before it for context
const probs = [];
lines.forEach((l, i) => {
  if (/\[(ERROR|ANOM|MARK)\]/.test(l) || /\[MAIN\] (RENDERER|child process|uncaught|load failed)/.test(l)) probs.push('--- ' + l, ...lines.slice(Math.max(0, i - 6), i).map((x) => '      ' + x));
});
show('Problems (errors, anomalies, F8 marks — with preceding context)', probs);
show('Warnings', [...new Set(lines.filter((l) => cat(l) === 'WARN').map((l) => l.replace(/^\S+\s+/, '')))].slice(0, 30));
const voiceMissing = [...new Set(lines.filter((l) => cat(l) === 'SAY' && /no recording|not ready/.test(l)).map((l) => l.replace(/^.*\[SAY\] /, '')))];
show(`Dialogue lines without a voice recording (${voiceMissing.length})`, voiceMissing.slice(0, 40));
const perf = lines.filter((l) => cat(l) === 'PERF').map((l) => +(l.match(/fps ([\d.]+)/) || [])[1]).filter((x) => x > 0);
if (perf.length) {
  const s = perf.slice().sort((a, b) => a - b);
  console.log(`\n== Performance: ${perf.length} samples, median ${s[s.length >> 1].toFixed(0)} fps, worst ${s[0].toFixed(0)} fps, best ${s[s.length - 1].toFixed(0)} fps`);
}
const last = lines.filter((l) => cat(l) === 'POS').pop();
if (last) console.log('\n== Last known position\n  ' + last);
console.log('\n== Last 15 lines'); for (const l of lines.slice(-15)) console.log('  ' + l);
