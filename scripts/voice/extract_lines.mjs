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
const lineHead = /s:\s*'([JDST])',\s*t:\s*/g;
// The string literals of the expression starting at i, up to the next key (", name:") or the closing brace / bracket
// at depth 0. Template literals with ${...} are dynamic and skipped (fixed ones go in EXTRA below).
function exprStrings(src, i) {
  const out = []; let depth = 0;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1, t = '';
      while (j < src.length && src[j] !== ch) { if (src[j] === '\\') { t += src[j + 1]; j += 2; } else t += src[j++]; }
      if (!(ch === '`' && src.slice(i, j).includes('${'))) out.push(t);
      i = j; continue;
    }
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') { if (depth === 0) break; depth--; }
    else if (ch === ',' && depth === 0) break;
  }
  return out;
}
// lines built at runtime whose text is still fixed: the night-4 bearings (Math.round of the true bearing)
const EXTRA = [['S', 'Relay A. 012.'], ['S', 'B. 308.']];
// choice options open with t: (the objectives table also does, but carries a target: right after)
const choiceRe = new RegExp('\\{\\s*t:\\s*' + STR + '(?!\\s*,\\s*target)', 'g');
const strRe = new RegExp(STR, 'g');
for (const f of files) {
  if (!fs.existsSync(f)) continue;
  const src = fs.readFileSync(f, 'utf8');
  // every string literal of the t: expression (plain, ternaries `c ? 'a' : 'b'`, double quotes, static templates)
  for (const m of src.matchAll(lineHead)) for (const t of exprStrings(src, m.index + m[0].length)) add(m[1], t);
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
for (const [w, t] of EXTRA) add(w, t);
fs.mkdirSync('scripts/voice/.cache', { recursive: true });
const lines = [...seen.values()];
fs.writeFileSync('scripts/voice/.cache/lines.json', JSON.stringify(lines, null, 1));
const n = (w) => lines.filter((l) => l.who === w).length;
console.log('lines:', lines.length, 'june:', n('J'), 'daniel:', n('D'), 'sam spoken:', n('S'), 'sam thoughts:', n('T'));
