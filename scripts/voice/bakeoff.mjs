// The Long Quiet — voice bake-off page: every candidate take side by side, current Qwen3 voice first.
//   node scripts/voice/bakeoff.mjs [--all]   ->  scripts/voice/.cache/bakeoff.html (open it in a browser)
// Pick the best take per line (radio buttons), then "Save picks" downloads picks.json: put it in
// scripts/voice/.cache/ and run  python scripts/voice/use.py --picks  to send those takes to the game.
// Without --all the page shows the bake-off lines from direction.json; with --all every line with a candidate.
import fs from 'node:fs';
import path from 'node:path';

const CACHE = 'scripts/voice/.cache';
const lines = JSON.parse(fs.readFileSync(path.join(CACHE, 'lines.json'), 'utf8'));
const direction = JSON.parse(fs.readFileSync('scripts/voice/direction.json', 'utf8'));
const enginesDir = path.join(CACHE, 'engines');
const engines = fs.existsSync(enginesDir) ? fs.readdirSync(enginesDir).filter((e) => fs.statSync(path.join(enginesDir, e)).isDirectory()).sort() : [];
const LABEL = {
  indextts: 'IndexTTS 2.5 · emotion vector',
  'indextts-emotext': 'IndexTTS 2.5 · emotion from note',
  chatterbox: 'Chatterbox Turbo · tags',
  'chatterbox-classic': 'Chatterbox · exaggeration',
  seedvc: 'Seed-VC · your performance',
  'seedvc-v2': 'Seed-VC v2 · your performance',
};
const takesOf = (engine, id) =>
  fs.readdirSync(path.join(enginesDir, engine)).filter((f) => f.startsWith(id + '_') && /_\d+\.wav$/.test(f)).sort();
const exists = (p) => fs.existsSync(path.join(CACHE, p));

const all = process.argv.includes('--all');
const bake = direction.bakeoff;
const shown = all
  ? lines.filter((l) => engines.some((e) => takesOf(e, l.id).length))
  : bake.map((id) => lines.find((l) => l.id === id)).filter(Boolean);
const qa = Object.fromEntries(engines.flatMap((e) => {
  const p = path.join(enginesDir, e, 'qa.json');
  return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')).map((r) => [e + '/' + r.take, r]) : [];
}));

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const row = (id, value, label, src, extra = '') => `
      <label class="take"><input type="radio" name="${id}" value="${esc(value)}"><span class="lab">${esc(label)}</span>
        <audio controls preload="none" src="${esc(src)}"></audio>${extra}</label>`;

let body = '';
for (const l of shown) {
  const d = { ...direction.defaults[l.who === 'J' ? 'june' : 'daniel'], ...(direction.lines[l.id] || {}) };
  let rows = '';
  if (fs.existsSync(path.join('public/voice', l.id + '.ogg'))) rows += row(l.id, 'current', 'Qwen3-TTS (in the game now)', `../../../public/voice/${l.id}.ogg`);
  for (const ext of ['wav', 'flac', 'mp3', 'ogg', 'm4a']) {
    if (exists(`performances/${l.id}.${ext}`)) { rows += `<div class="take perf"><span></span><span class="lab">your performance (Seed-VC source)</span><audio controls preload="none" src="performances/${l.id}.${ext}"></audio></div>`; break; }
  }
  for (const e of engines) {
    for (const f of takesOf(e, l.id)) {
      const k = f.slice(l.id.length + 1, -4);
      const q = qa[e + '/' + f.slice(0, -4)];
      const badge = q ? `<span class="qa ${q.ok ? 'ok' : 'bad'}" title="${esc('heard: ' + q.hyp)}">WER ${q.wer}</span>` : '';
      rows += row(l.id, `${e}/${f}`, `${LABEL[e] || e} · take ${k}`, `engines/${e}/${f}`, badge);
    }
  }
  body += `
  <section>
    <div class="who">${l.who === 'J' ? 'June' : 'Daniel'} <span class="id">${l.id}</span></div>
    <p class="line">${esc(l.text)}</p>
    ${d.note ? `<p class="note">${esc(d.note)}</p>` : ''}
    ${d.tagged ? `<p class="tagged">${esc(d.tagged)}</p>` : ''}
    <div class="takes">${rows || '<em>no takes yet</em>'}</div>
  </section>`;
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The Long Quiet — Voice bake-off</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Josefin+Sans:wght@300;600&family=Cormorant+Garamond:ital,wght@1,400;1,500&display=swap" rel="stylesheet">
<style>
:root{--bg:#1b1220;--panel:#261a2c;--line:#3a2a40;--text:#f4ead6;--dim:#b9a99a;--ember:#e8794a;--june:#ffb36b}
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;background:var(--bg);color:var(--text);font:15px/1.5 'Josefin Sans',system-ui,sans-serif}
main{max-width:980px;margin:0 auto;padding:40px 16px 120px}
h1{font-weight:300;letter-spacing:.35em;text-transform:uppercase;font-size:22px;margin:0 0 6px}
.sub{font-family:'Cormorant Garamond',serif;font-style:italic;color:var(--dim);font-size:19px;margin:0 0 32px}
section{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px 20px;margin:0 0 18px}
.who{letter-spacing:.25em;text-transform:uppercase;font-size:12px;color:var(--june);font-weight:600}
.id{color:var(--dim);letter-spacing:0;font-weight:300;margin-left:8px;text-transform:none}
.line{font-size:18px;margin:8px 0 4px}
.note{font-family:'Cormorant Garamond',serif;font-style:italic;color:var(--dim);font-size:18px;margin:0 0 4px}
.tagged{font-size:13px;color:var(--ember);margin:0 0 10px}
.take{display:grid;grid-template-columns:20px minmax(0,230px) minmax(0,1fr) auto;gap:10px;align-items:center;padding:5px 0;border-top:1px solid var(--line);cursor:pointer}
.take input{accent-color:var(--ember)}.lab{font-size:13px}audio{width:100%;height:32px}
.perf{cursor:default;color:var(--dim)}
.qa{font-size:11px;padding:2px 6px;border-radius:4px}.ok{background:#2f4a32}.bad{background:#5a2a22}
.bar{position:fixed;left:0;right:0;bottom:0;background:#120c16ee;border-top:1px solid var(--line);padding:12px 16px;display:flex;gap:14px;justify-content:center;align-items:center}
button{font:inherit;letter-spacing:.2em;text-transform:uppercase;background:var(--ember);color:#1b1220;border:0;border-radius:6px;padding:9px 18px;cursor:pointer}
#count{color:var(--dim);font-size:13px}
@media (max-width:640px){.take{grid-template-columns:20px 1fr}.take audio{grid-column:1/-1}}
</style></head><body><main>
<h1>Voice bake-off</h1>
<p class="sub">${shown.length} lines · ${engines.length ? engines.map((e) => LABEL[e] || e).join(' · ') : 'no engine takes yet'}</p>
${body}
</main>
<div class="bar"><span id="count"></span><button id="save">Save picks</button></div>
<script>
const KEY = 'lq-voice-picks';
let picks = {};
try { picks = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
for (const [id, v] of Object.entries(picks)) {
  const el = document.querySelector('input[name="' + id + '"][value="' + CSS.escape(v) + '"]');
  if (el) el.checked = true;
}
const count = () => { document.getElementById('count').textContent = Object.keys(picks).length + ' picked'; };
count();
document.addEventListener('change', (e) => {
  if (e.target.type !== 'radio') return;
  picks[e.target.name] = e.target.value;
  try { localStorage.setItem(KEY, JSON.stringify(picks)); } catch (err) {}
  count();
});
// one player at a time
document.addEventListener('play', (e) => { for (const a of document.querySelectorAll('audio')) if (a !== e.target) a.pause(); }, true);
document.getElementById('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(picks, null, 1)], { type: 'application/json' }));
  a.download = 'picks.json';
  a.click();
};
</script></body></html>`;

fs.writeFileSync(path.join(CACHE, 'bakeoff.html'), html);
console.log(`bake-off page: ${path.resolve(CACHE, 'bakeoff.html')}  (${shown.length} lines, engines: ${engines.join(', ') || 'none yet'})`);
