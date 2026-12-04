// Dev helper: a video of a scripted scene, silently. The game runs in capture mode with rec=fps: game time steps one
// frame per rendered frame and each frame is saved; every sound and voice line it plays is logged with its time, and the
// soundtrack is mixed here from the same recordings (capture runs are muted), with the room's ambience bed under it.
//   node scripts/dev/video.mjs <name> "<debug hash, e.g. debug&day=5&h=4.6&nohud&flash&haul=1500>" <seconds> [fps] [bed]
//   -> captures/<name>.mp4   (LQ_SIZE=WxH for the frame size; bed = an ambience loop from public/sfx, default none)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const [name, hash, secs = '30', fpsArg = '30', bed = ''] = process.argv.slice(2);
const fps = +fpsArg, seconds = +secs;
const FF = process.env.FFMPEG || 'ffmpeg';
const recDir = path.resolve(`captures/rec_${name}`);
const logDir = path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'The Long Quiet', 'logs');
const before = new Set(fs.existsSync(logDir) ? fs.readdirSync(logDir) : []);
const MIX_ONLY = process.env.LQ_MIX_ONLY; // re-mix and re-encode the last recording of this name without re-recording
if (!MIX_ONLY) {
fs.rmSync(recDir, { recursive: true, force: true });
console.log(`recording ${seconds} s at ${fps} fps ...`);
spawnSync(process.execPath, ['scripts/capture.mjs', `captures/${name}_end.png`, `${hash}&rec=${fps}&recfor=${seconds}`, String(30 * 60 * 1000)],
  { stdio: 'ignore', env: { ...process.env, LQ_REC_DIR: recDir }, timeout: 35 * 60 * 1000 });
}
const frames = fs.existsSync(recDir) ? fs.readdirSync(recDir).filter((f) => f.endsWith('.png')).length : 0;
console.log('frames', frames);
if (!frames) process.exit(1);

// the sounds the scene played, from the capture log
const logF = fs.readdirSync(logDir).filter((f) => (MIX_ONLY || !before.has(f)) && /^capture-.*\.log$/.test(f)).sort().reverse()
  .find((f) => fs.readFileSync(path.join(logDir, f), 'utf8').includes('[REC] start'));
const events = [];
for (const line of fs.readFileSync(path.join(logDir, logF), 'utf8').split('\n')) {
  const m = line.match(/\[REC\] (\{.*\})\s*$/);
  if (m) events.push(JSON.parse(m[1]));
}
const sfx = JSON.parse(fs.readFileSync('public/sfx/index.json', 'utf8'));
const voices = JSON.parse(fs.readFileSync('public/voice/lines.json', 'utf8'));
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const inputs = [], chains = [];
let nIn = 0; // audio inputs (ffmpeg input 0 is the frames)
const add = (file, t, gain, rate = 1) => {
  const i = ++nIn;
  inputs.push('-i', file);
  const r = rate !== 1 ? `asetrate=44100*${rate.toFixed(3)},aresample=44100,` : '';
  chains.push(`[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo,${r}volume=${gain.toFixed(3)},adelay=${Math.round(t * 1000)}|${Math.round(t * 1000)}[a${i}]`);
};
for (const e of events) {
  if (e.k === 'sfx' && sfx[e.name] && !sfx[e.name].loop) {
    const files = sfx[e.name].files;
    add(`public/sfx/${files[Math.floor(rnd() * files.length)]}`, e.t + e.delay, e.gain * 0.9, e.rate * (1 + (rnd() * 2 - 1) * 0.03));
  } else if (e.k === 'voice') {
    const v = voices[`${e.who}|${e.text}`];
    if (v) add(`public/voice/${v.file}`, e.t, e.who === 'S' || e.who === 'T' ? 1.1 : 1.0);
  }
}
if (bed && sfx[bed]) {
  const i = ++nIn;
  inputs.push('-stream_loop', '-1', '-i', `public/sfx/${sfx[bed].files[0]}`);
  chains.push(`[${i}:a]aformat=sample_rates=44100:channel_layouts=stereo,volume=0.45,atrim=0:${seconds},afade=t=out:st=${Math.max(0, seconds - 3)}:d=3[a${i}]`);
}
const n = nIn;
const mix = n ? `${chains.join(';')};${Array.from({ length: n }, (_, i) => `[a${i + 1}]`).join('')}amix=inputs=${n}:normalize=0:duration=longest,atrim=0:${seconds},alimiter=limit=0.9[aout]` : null;
const out = `captures/${name}.mp4`;
const args = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(recDir, 'f%05d.png'), ...inputs];
if (mix) args.push('-filter_complex', mix, '-map', '0:v', '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k');
// the capture window can come out a few pixels larger than asked: crop to LQ_SIZE (or to even dimensions)
const [vw, vh] = (process.env.LQ_SIZE || '').split('x').map(Number);
args.push('-vf', vw ? `crop=${vw}:${vh}` : 'crop=trunc(iw/2)*2:trunc(ih/2)*2');
args.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', '-shortest', out);
const r = spawnSync(FF, args, { stdio: 'inherit' });
console.log(r.status === 0 ? `${out}  (${events.length} sound events)` : 'ffmpeg failed');
