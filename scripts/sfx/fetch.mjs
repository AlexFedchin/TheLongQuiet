// Real-sound pipeline: download → analyze → build.
//   node scripts/sfx/fetch.mjs download          raw files + verified license metadata into scripts/sfx/.cache/
//   node scripts/sfx/fetch.mjs analyze [ids...]  spectrogram + waveform PNGs into scripts/sfx/.cache/analysis/
//   node scripts/sfx/fetch.mjs build [ids...]    cut / loop / normalize → public/sfx/*.ogg, public/sfx/index.json, CREDITS.md
// Needs ffmpeg with libvorbis: $FFMPEG or `ffmpeg` on PATH.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SOURCES } from './sources.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CACHE = path.join(ROOT, 'scripts/sfx/.cache');
const RAW = path.join(CACHE, 'raw');
const OUT = path.join(ROOT, 'public/sfx');
const FFMPEG = process.env.FFMPEG || 'ffmpeg';
const SR = 44100;
const UA = { 'User-Agent': 'Mozilla/5.0 (sound pipeline)' };
fs.mkdirSync(RAW, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const metaPath = (src) => path.join(RAW, src.replace(/[^a-z0-9]+/gi, '_') + '.json');
const readMeta = (src) => JSON.parse(fs.readFileSync(metaPath(src), 'utf8'));
const dB = (x) => 20 * Math.log10(x + 1e-12);

// ------------------------------------------------------------------ download
async function download() {
  const seen = new Set();
  let pieces = null;
  for (const s of SOURCES) {
    if (seen.has(s.src)) continue;
    seen.add(s.src);
    if (fs.existsSync(metaPath(s.src))) continue;
    const [kind, key] = [s.src.slice(0, 2), s.src.slice(3)];
    let meta;
    if (kind === 'fs') {
      const res = await fetch(`https://freesound.org/s/${key}/`, { headers: UA });
      const html = await res.text();
      const user = (res.url.match(/\/people\/([^/]+)\/sounds\//) || [])[1];
      const prev = (html.match(new RegExp(`cdn\\.freesound\\.org/previews/\\d+/${key}_\\d+`)) || [])[0];
      const title = ((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');
      const lic = (html.match(/creativecommons\.org\/(publicdomain\/zero\/1\.0|licenses\/by\/[0-9.]+)\//) || [])[1];
      if (!prev || !user || !lic) throw new Error(`freesound ${key}: could not read page (user=${user} lic=${lic} prev=${prev})`);
      meta = { src: s.src, title, author: decodeURIComponent(user), url: `https://freesound.org/people/${user}/sounds/${key}/`, license: lic.startsWith('publicdomain') ? 'CC0 1.0' : 'CC BY ' + lic.split('/')[2], file: 'https://' + prev + '-hq.ogg', ext: 'ogg' };
    } else if (kind === 'im') {
      if (!pieces) pieces = await (await fetch('https://incompetech.com/music/royalty-free/pieces.json', { headers: UA })).json();
      const p = pieces.find((x) => x.title === key);
      if (!p) throw new Error('incompetech: no piece ' + key);
      meta = { src: s.src, title: p.title, author: 'Kevin MacLeod', url: 'https://incompetech.com', license: 'CC BY 4.0', file: 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/' + encodeURIComponent(p.filename), ext: 'mp3' };
    } else if (kind === 'og') {
      // oga:<page slug>/<file name as on the page>: OpenGameArt; the page's license list must include CC-BY or CC0
      const [slug, ...rest] = s.src.slice(4).split('/');
      const fname = rest.join('/');
      const html = await (await fetch(`https://opengameart.org/content/${slug}`, { headers: UA })).text();
      const licBlock = (html.match(/field-name-field-art-licenses[\s\S]*?<\/div><\/div><\/div>/) || [''])[0];
      const lics = [...licBlock.matchAll(/creativecommons\.org\/(licenses\/by\/[0-9.]+|publicdomain\/zero\/1\.0)\//g)].map((m) => m[1]);
      const author = ((html.match(/field-name-author-submitter[\s\S]*?Author:[\s\S]*?<a href="\/users\/[^"]+">([^<]+)<\/a>/) || [])[1] || '').trim();
      const album = ((html.match(/<h2>((?!User login)[^<]+)<\/h2>/) || [])[1] || '').trim();
      if (!lics.length || !author || !html.includes('/sites/default/files/' + fname)) throw new Error(`opengameart ${slug}: license=${lics} author=${author} file found=${html.includes(fname)}`);
      const lic = lics.find((l) => l.startsWith('publicdomain')) ? 'CC0 1.0' : 'CC BY ' + lics[0].split('/')[2];
      const track = decodeURIComponent(fname).replace(/\.[a-z0-9]+$/i, '').replace(/^\d+\s*/, '').replace(/[_ ]+\d?(_0)?$/, '').replace(/_/g, ' ').trim();
      meta = { src: s.src, title: s.title || track, album, author: s.author || author, url: `https://opengameart.org/content/${slug}`, license: lic, file: 'https://opengameart.org/sites/default/files/' + fname, ext: fname.split('.').pop().toLowerCase() };
    } else throw new Error('unknown source ' + s.src);
    const r = await fetch(meta.file, { headers: UA });
    if (!r.ok) throw new Error(`${s.src}: ${r.status} ${meta.file}`);
    fs.writeFileSync(metaPath(s.src).replace(/\.json$/, '.' + meta.ext), Buffer.from(await r.arrayBuffer()));
    fs.writeFileSync(metaPath(s.src), JSON.stringify(meta, null, 2));
    console.log(`ok  ${s.src.padEnd(28)} ${meta.license.padEnd(10)} ${meta.author} — ${meta.title}`);
    await sleep(600);
  }
}

// ------------------------------------------------------------------ audio io
function rawFile(src) { const m = readMeta(src); return metaPath(src).replace(/\.json$/, '.' + m.ext); }

function decode(s, channels) {
  const af = [];
  if (s.dn) af.push(`afftdn=nr=${s.dn}:nf=-40:tn=1`); // broadband noise reduction (hissy field recordings)
  if (s.hp) af.push(`highpass=f=${s.hp}:p=2`);
  if (s.lp) af.push(`lowpass=f=${s.lp}:p=2`);
  const args = ['-v', 'error'];
  if (s.start) args.push('-ss', String(s.start));
  args.push('-i', rawFile(s.src));
  if (s.type === 'loop') args.push('-t', String(s.dur + s.xf));
  else if (s.type === 'shot' || (s.type === 'music' && s.dur)) args.push('-t', String(s.dur));
  if (af.length) args.push('-af', af.join(','));
  args.push('-f', 'f32le', '-ac', String(channels), '-ar', String(SR), '-');
  const r = spawnSync(FFMPEG, args, { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error(r.stderr.toString());
  const b = r.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
}

function encode(data, channels, file, q) {
  const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-f', 'f32le', '-ac', String(channels), '-ar', String(SR), '-i', '-', '-c:a', 'libvorbis', '-q:a', String(q), file], { input: Buffer.from(data.buffer, data.byteOffset, data.byteLength) });
  if (r.status !== 0) throw new Error(r.stderr.toString());
}

// ------------------------------------------------------------------ dsp helpers
const frames = (d, ch) => d.length / ch;
function envelope(d, ch, hop) { // RMS per hop (samples), mono-summed
  const n = Math.floor(frames(d, ch) / hop), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * hop; j < (i + 1) * hop; j++) for (let c = 0; c < ch; c++) { const v = d[j * ch + c]; s += v * v; } e[i] = Math.sqrt(s / (hop * ch)); }
  return e;
}
function cut(d, ch, a, b) { return d.slice(Math.max(0, a) * ch, Math.min(frames(d, ch), b) * ch); }
function fade(d, ch, fin, fout) {
  const n = frames(d, ch), fi = Math.floor(fin * SR), fo = Math.floor(fout * SR);
  for (let i = 0; i < n; i++) {
    let g = 1;
    if (i < fi) g *= Math.sin((i / fi) * Math.PI / 2);
    if (i > n - fo) g *= Math.sin(((n - i) / fo) * Math.PI / 2);
    for (let c = 0; c < ch; c++) d[i * ch + c] *= g;
  }
  return d;
}
function stats(d) { let s = 0, p = 0; for (const v of d) { s += v * v; p = Math.max(p, Math.abs(v)); } return { rms: Math.sqrt(s / d.length), peak: p }; }
function normRms(d, level, ceiling = -1) {
  const { rms, peak } = stats(d);
  const g = Math.min(Math.pow(10, level / 20) / rms, Math.pow(10, ceiling / 20) / peak);
  for (let i = 0; i < d.length; i++) d[i] *= g;
  return d;
}
function normPeak(d, level = -3) { const { peak } = stats(d); const g = Math.pow(10, level / 20) / peak; for (let i = 0; i < d.length; i++) d[i] *= g; return d; }

// seamless loop: out[t] = S[t] for t >= xf, S[t]*in + S[L+t]*out for t < xf  (out[L-1] → out[0] continues S naturally)
function makeLoop(d, ch, L, X) {
  const x = Math.floor(X * SR), n = Math.min(Math.floor(L * SR), frames(d, ch) - x), out = new Float32Array(n * ch);
  for (let i = 0; i < n; i++) {
    const a = i < x ? Math.sin((i / x) * Math.PI / 2) : 1, b = i < x ? Math.cos((i / x) * Math.PI / 2) : 0;
    for (let c = 0; c < ch; c++) out[i * ch + c] = d[i * ch + c] * a + (b ? d[(i + n) * ch + c] * b : 0);
  }
  return out;
}

// short hits: onset = envelope jumps well above its recent past and above the noise floor
function findSlices(d, ch, s) {
  const hop = Math.floor(SR * 0.005), e = envelope(d, ch, hop);
  const sorted = [...e].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.2)], top = sorted[Math.floor(sorted.length * 0.995)];
  const thr = Math.max(floor * 4, top * 0.12);
  const len = Math.floor(s.len * SR), gap = Math.floor((s.gap ?? s.len * 0.9) * SR / hop), hits = [];
  for (let i = 10; i < e.length; i++) {
    let past = 0; for (let k = i - 10; k < i; k++) past += e[k]; past /= 10;
    if (e[i] > thr && e[i] > past * 3) {
      let pk = 0; for (let k = i; k < Math.min(e.length, i + 20); k++) pk = Math.max(pk, e[k]);
      hits.push({ at: Math.max(0, (i - 2) * hop), pk });
      i += gap;
    }
  }
  // score each candidate by how clean its attack is: head peak vs. the level of its own tail
  const sc = (h) => {
    const a = Math.floor(h.at / hop), L = Math.floor(len / hop);
    let head = 0, tail = 0, nt = 0;
    for (let k = a; k < Math.min(e.length, a + 12); k++) head = Math.max(head, e[k]);
    for (let k = a + Math.floor(L * 0.6); k < Math.min(e.length, a + L); k++) { tail += e[k]; nt++; }
    return head / (tail / Math.max(1, nt) + floor + 1e-9);
  };
  for (const h of hits) h.score = sc(h);
  const pick = hits.sort((x, y) => y.score - x.score).slice(0, s.n);
  return pick.sort((a, b) => a.at - b.at).map((h) => fade(cut(d, ch, h.at, h.at + len), ch, 0.002, s.len * 0.45));
}

// events separated by quiet: smooth envelope, regions above floor+X dB, merge small gaps, keep the loudest n of fitting length
function findPhrases(d, ch, s) {
  const hop = Math.floor(SR * 0.02), e = envelope(d, ch, hop);
  const sorted = [...e].sort((a, b) => a - b), floor = sorted[Math.floor(sorted.length * 0.25)], top = sorted[Math.floor(sorted.length * 0.99)];
  const thr = Math.max(floor * 3, top * 0.08);
  const regs = [];
  let on = -1;
  for (let i = 0; i <= e.length; i++) {
    const a = i < e.length && e[i] > thr;
    if (a && on < 0) on = i;
    if (!a && on >= 0) { regs.push([on, i]); on = -1; }
  }
  const mergeGap = (s.gap ?? 0.35) / 0.02, merged = [];
  for (const r of regs) { const l = merged[merged.length - 1]; if (l && r[0] - l[1] < mergeGap) l[1] = r[1]; else merged.push([...r]); }
  const fit = merged.map(([a, b]) => { let pk = 0; for (let i = a; i < b; i++) pk = Math.max(pk, e[i]); return { a, b, pk, dur: (b - a) * 0.02 }; })
    .filter((r) => r.dur >= s.min && r.dur <= s.max).sort((x, y) => y.pk - x.pk).slice(0, s.n).sort((x, y) => x.a - y.a);
  const pad = Math.floor(0.12 * SR);
  return fit.map((r) => fade(cut(d, ch, r.a * hop - pad, r.b * hop + pad * 2), ch, 0.05, 0.25));
}

function trimIR(d, ch, dur) {
  const { peak } = stats(d);
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < peak * 0.1) i++;
  const a = Math.max(0, Math.floor(i / ch) - Math.floor(SR * 0.002));
  return normPeak(fade(cut(d, ch, a, a + Math.floor(dur * SR)), ch, 0.0005, dur * 0.3), -1);
}

// ------------------------------------------------------------------ build
function build(only) {
  fs.mkdirSync(OUT, { recursive: true });
  const indexPath = path.join(OUT, 'index.json');
  const index = fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')) : {};
  for (const s of SOURCES) {
    if (only.length && !only.includes(s.id)) continue;
    const stereo = s.mono === false || (s.mono === undefined && (s.type === 'loop' || s.type === 'music' || s.type === 'ir'));
    const ch = stereo ? 2 : 1;
    const d = decode(s, ch);
    let clips;
    if (s.type === 'loop') clips = [normRms(makeLoop(d, ch, s.dur, s.xf), s.level ?? -20)];
    else if (s.type === 'music') clips = [normRms(fade(d, ch, s.fadeIn ?? 0.01, s.fadeOut ?? 0.05), s.level ?? -20)];
    else if (s.type === 'shot') clips = [normPeak(fade(d, ch, s.fadeIn ?? 0.003, s.fadeOut ?? Math.min(0.15, s.dur * 0.3)), s.level ?? -3)];
    else if (s.type === 'slices') clips = findSlices(d, ch, s).map((c) => normPeak(c, s.level ?? -3));
    else if (s.type === 'ir') clips = [trimIR(d, ch, s.dur)];
    else if (s.type === 'phrases') clips = findPhrases(d, ch, s).map((c) => normPeak(c, s.level ?? -3));
    if (s.drop) clips = clips.filter((_, i) => !s.drop.includes(i));
    if (!clips.length) throw new Error(s.id + ': nothing found');
    for (const c of clips) { const st = stats(c); if (!(st.peak > 0.01) || Number.isNaN(st.rms)) throw new Error(s.id + ': silent or NaN output'); }
    for (const f of fs.readdirSync(OUT)) if (f === s.id + '.ogg' || new RegExp(`^${s.id}_\\d+\\.ogg$`).test(f)) fs.unlinkSync(path.join(OUT, f));
    const files = clips.map((c, i) => {
      const name = clips.length > 1 ? `${s.id}_${i}.ogg` : `${s.id}.ogg`;
      encode(c, ch, path.join(OUT, name), s.type === 'music' || s.type === 'loop' ? 4 : 5);
      return name;
    });
    index[s.id] = { files, loop: s.type === 'loop', dur: +(frames(clips[0], ch) / SR).toFixed(2) };
    const kb = files.reduce((a, f) => a + fs.statSync(path.join(OUT, f)).size, 0) / 1024;
    console.log(`${s.id.padEnd(16)} ${String(files.length).padStart(2)} file(s)  ${index[s.id].dur}s  ${kb.toFixed(0)} KB`);
  }
  const ordered = {};
  for (const s of SOURCES) if (index[s.id]) ordered[s.id] = index[s.id];
  fs.writeFileSync(indexPath, JSON.stringify(ordered, null, 1));
  writeCredits();
}

function writeCredits() {
  const rows = [], seen = new Set();
  for (const s of SOURCES) {
    if (seen.has(s.src)) continue;
    seen.add(s.src);
    const m = readMeta(s.src);
    const used = SOURCES.filter((x) => x.src === s.src).map((x) => '`' + x.id + '`').join(', ');
    rows.push(`| ${used} | [${m.title.replace(/ by [^ ]+$/, '').replace(/\|/g, '/')}](${m.src.startsWith('im') ? 'https://incompetech.com/music/royalty-free/' : m.url}) | ${m.author} | ${m.license} |`);
  }
  const md = `# Sound & music credits

All sound effects, ambience and music in *The Long Quiet* are real recordings. They were downloaded from
[Freesound](https://freesound.org), [OpenGameArt](https://opengameart.org) and [incompetech](https://incompetech.com), then trimmed, looped and level-matched
(\`scripts/sfx/\`). Voices are recorded separately (see \`public/voice\`).

Music by **bbatv** ("PEACE is king here.", CC BY 3.0), **migfus20** and **SpringySpringo** (CC BY 4.0) from OpenGameArt,
and **Kevin MacLeod** (incompetech.com), licensed under
[Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/).
Freesound recordings are [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) unless marked otherwise.
Thank you to every recordist below.

| Used as | Source | Author | License |
|---|---|---|---|
${rows.join('\n')}

## 3D models

June is ["Casual NPC Woman | Free Low-Poly 3D Model"](https://sketchfab.com/3d-models/casual-npc-woman-free-low-poly-3d-model-48902da4e3f8494b80e349a3cb819385)
by **Stan** ([Sketchfab](https://sketchfab.com/Stas_SayHallo)), licensed under
[CC BY 4.0](http://creativecommons.org/licenses/by/4.0/). Changed for the game: bag removed, recoloured (a brown coat,
cream sweater, jeans, boots, auburn hair), a braid added, posed (\`scripts/models/\`).
`;
  fs.writeFileSync(path.join(ROOT, 'CREDITS.md'), md);
  fs.writeFileSync(path.join(OUT, 'CREDITS.md'), md); // ships inside the game build too
}

// ------------------------------------------------------------------ analyze
function analyze(only) {
  const dir = path.join(CACHE, 'analysis');
  fs.mkdirSync(dir, { recursive: true });
  for (const s of SOURCES) {
    if (only.length && !only.includes(s.id)) continue;
    const out = path.join(dir, s.id + '.png');
    const r = spawnSync(FFMPEG, ['-v', 'error', '-y', '-i', rawFile(s.src), '-filter_complex',
      `[0:a]aformat=channel_layouts=mono,asplit=2[a][b];[a]showspectrumpic=s=1000x200:legend=0:scale=log:fscale=log[s];[b]showwavespic=s=1000x70:colors=white:scale=sqrt[w];[s][w]vstack=inputs=2[s2];[s2]pad=iw:ih+6[o]`, '-map', '[o]', '-frames:v', '1', out]);
    if (r.status !== 0) console.log(s.id, r.stderr.toString().slice(0, 300));
  }
  // contact sheet of everything analyzed in this run
  const pngs = SOURCES.filter((s) => !only.length || only.includes(s.id)).map((s) => path.join(dir, s.id + '.png')).filter((f) => fs.existsSync(f));
  if (pngs.length > 1) spawnSync(FFMPEG, ['-v', 'error', '-y', ...pngs.flatMap((f) => ['-i', f]), '-filter_complex', pngs.map((_, i) => `[${i}:v]`).join('') + `vstack=inputs=${pngs.length}`, path.join(dir, '_sheet.png')]);
  console.log('analysis →', dir);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'download') await download();
else if (cmd === 'analyze') analyze(rest);
else if (cmd === 'build') build(rest);
else if (cmd === 'credits') writeCredits();
else console.log('usage: fetch.mjs download | analyze [ids] | build [ids] | credits');
