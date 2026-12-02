// Collects every voiced line from the story script into scripts/voice/.cache/lines.json:
// June (J), Daniel (D), and the player character Sam: spoken lines (S), thoughts he really voices (T, including the
// cabin's "muse" one-liners; what he only notices or reads is an N line, subtitle only, never recorded) and the dialogue choices the player can pick (spoken as S at runtime; "[Radio] ..." choices
// are spoken without the tag, other "[...]" choices stay silent).
import fs from 'node:fs';
import crypto from 'node:crypto';

const files = ['src/story/story.js', 'src/story/script.js', 'src/story/side.js', 'src/world/cabin.js', 'src/world/props.js', 'src/world/interiors.js'];
const PREFIX = { J: 'june_', D: 'daniel_', S: 'sam_', T: 'samt_' };
const seen = new Map();
const unq = (s) => s.replace(/\\'/g, "'").replace(/\\"/g, '"');
const add = (who, text) => {
  if (!/[A-Za-z]/.test(text)) return; // "..." silences stay silent
  const key = who + '|' + text;
  if (seen.has(key)) return;
  const id = PREFIX[who] + crypto.createHash('sha1').update(key).digest('hex').slice(0, 10);
  seen.set(key, { who, text, id });
};
const STR = "'((?:[^'\\\\]|\\\\.)*)'";
const lineRe = new RegExp("s:\\s*'([JDST])',\\s*t:\\s*" + STR, 'g');
// choice options open with t: (the objectives table also does, but carries a target: right after)
const choiceRe = new RegExp('\\{\\s*t:\\s*' + STR + '(?!\\s*,\\s*target)', 'g');
const strRe = new RegExp(STR, 'g');
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(lineRe)) add(m[1], unq(m[2]));
  // the bed's "not yet" thoughts (a phase -> line table in trySleep) and the fallback
  const tbl = src.match(/const lines = \{([\s\S]*?)\};/);
  if (tbl) for (const m of tbl[1].matchAll(strRe)) if (m[1].includes(' ') || m[1].length > 3) add('T', unq(m[1]));
  if (f.includes('story') && src.includes("'I can\\'t sleep now.'")) add('T', "I can't sleep now.");
  // side.js: the POI / approach / chore tables are things Sam notices (shown as N lines, subtitle only). The one
  // entry he says out loud is the apple (story.js passes it with aloud = true).
  if (f.includes('side.js')) {
    const body = src.match(new RegExp('export const POI_THOUGHTS = \\{([\\s\\S]*?)\\n\\};'));
    if (body) for (const m of body[1].matchAll(new RegExp('^\\s*(\\w+):\\s*' + STR, 'gm'))) if (m[1] === 'apple1') add('T', unq(m[2]));
  }
  // story.js: thoughts picked at runtime (stone skips)
  for (const line of src.split('\n')) if (/const t = n === 1/.test(line)) for (const m of line.matchAll(strRe)) if (m[1].includes(' ')) add('T', unq(m[1]));
  if (f.includes('story')) {
    for (const m of src.matchAll(choiceRe)) {
      let t = unq(m[1]);
      if (t.startsWith('[Radio]')) t = t.replace('[Radio]', '').trim();
      else if (t.startsWith('[')) continue;
      add('S', t);
    }
  }
  // muse(g, ...) one-liners are voiced thoughts (think(g, ...) ones are N notes, never voiced): every string literal
  // inside the call (handles ternaries and arrays)
  for (const line of src.split('\n')) {
    const i = line.indexOf('muse(g,');
    if (i < 0 || line.includes('const muse')) continue;
    for (const m of line.slice(i).matchAll(strRe)) if (m[1].includes(' ')) add('T', unq(m[1]));
  }
}
fs.mkdirSync('scripts/voice/.cache', { recursive: true });
const lines = [...seen.values()];
fs.writeFileSync('scripts/voice/.cache/lines.json', JSON.stringify(lines, null, 1));
const n = (w) => lines.filter((l) => l.who === w).length;
console.log('lines:', lines.length, 'june:', n('J'), 'daniel:', n('D'), 'sam spoken:', n('S'), 'sam thoughts:', n('T'));
