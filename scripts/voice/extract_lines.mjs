// Collects every voiced line (June, Daniel) from the story script into scripts/voice/.cache/lines.json
import fs from 'node:fs';
import crypto from 'node:crypto';

const files = ['src/story/story.js', 'src/story/script.js'];
const seen = new Map();
const re = /s:\s*'([JD])',\s*t:\s*'((?:[^'\\]|\\.)*)'/g;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8');
  for (const m of src.matchAll(re)) {
    const who = m[1];
    const text = m[2].replace(/\\'/g, "'").replace(/\\"/g, '"');
    if (!/[A-Za-z]/.test(text)) continue; // "..." silences stay silent
    const key = who + '|' + text;
    if (seen.has(key)) continue;
    const id = (who === 'J' ? 'june_' : 'daniel_') + crypto.createHash('sha1').update(key).digest('hex').slice(0, 10);
    seen.set(key, { who, text, id });
  }
}
fs.mkdirSync('scripts/voice/.cache', { recursive: true });
const lines = [...seen.values()];
fs.writeFileSync('scripts/voice/.cache/lines.json', JSON.stringify(lines, null, 1));
console.log('lines:', lines.length, 'june:', lines.filter((l) => l.who === 'J').length, 'daniel:', lines.filter((l) => l.who === 'D').length);
