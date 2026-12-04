"""The Long Quiet — automatic listening test for recorded voice takes.

Whisper (large-v3-turbo, local) transcribes every take; the word error rate against the script
flags slurred, skipped or invented words. Failed takes are deleted so record.py re-records them.

    <venv>/python scripts/voice/qa.py [--max-wer 0.3] [--keep] [--engine indextts|chatterbox|...]  [--ids a,b]
Writes scripts/voice/.cache/qa.json (or engines/<engine>/qa.json).

--engine checks the candidate takes of an alternative engine (engines/<engine>/<id>_<k>.wav) instead.
Expressive takes run longer (sighs, held pauses), so the slow-pace limit is relaxed for lines whose
direction.json entry has tags or a "pace" above 1.
"""
import json
import os
import re
import sys

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '.cache')
TAKES = os.path.join(CACHE, 'takes')
ENGINES = os.path.join(CACHE, 'engines')
WHISPER = os.environ.get('WHISPER_MODEL', r'F:\LastBastion\last-bastion\scripts\audio\.cache\models\whisper\large-v3-turbo.pt')
sys.path.insert(0, HERE)
from common import spoken  # noqa: E402

NUM = {'one': '1', 'two': '2', 'three': '3', 'four': '4', 'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9', 'zero': '0'}


TENS = {'twenty': 20, 'thirty': 30, 'forty': 40, 'fifty': 50, 'sixty': 60, 'seventy': 70, 'eighty': 80, 'ninety': 90}
ONES = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9}


def words(s):
    s = s.lower().replace('’', "'").replace('goodnight', 'good night')
    s = re.sub(r"[^a-z0-9' ]+", ' ', s)  # hyphens become spaces: forty-one -> forty one
    toks = [w.strip("'") for w in s.split() if w.strip("'") not in ('uh', 'um', 'hmm', 'mm', '')]
    out, i = [], 0
    while i < len(toks):
        w = toks[i]
        if w in TENS and i + 1 < len(toks) and toks[i + 1] in ONES:
            out.append(str(TENS[w] + ONES[toks[i + 1]]))
            i += 2
            continue
        out.append(str(TENS[w]) if w in TENS else NUM.get(w, w))
        i += 1
    return out


NUMWORDS = set(NUM) | set(TENS) | {'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
                                  'eighteen', 'nineteen', 'hundred', 'thousand', 'point', 'oh', 'and'}


def wer(ref, hyp):
    e = _wer(words(ref), words(hyp))
    # Whisper writes numbers as digits ("211,000", "146.52"): if the line has numbers, compare it without them too
    def strip(ws):
        return [w for w in ws if w not in NUMWORDS and not w.isdigit()]
    r, h = words(ref), words(hyp)
    if any(w.isdigit() or w in NUMWORDS for w in r) and any(w.isdigit() for w in h):
        e = min(e, _wer(strip(r), strip(h)))
    return e


def _wer(r, h):
    d = np.zeros((len(r) + 1, len(h) + 1), int)
    d[:, 0] = np.arange(len(r) + 1)
    d[0, :] = np.arange(len(h) + 1)
    for i in range(1, len(r) + 1):
        for j in range(1, len(h) + 1):
            d[i, j] = min(d[i - 1, j] + 1, d[i, j - 1] + 1, d[i - 1, j - 1] + (r[i - 1] != h[j - 1]))
    return d[len(r), len(h)] / max(1, len(r))


def takes_for(lines, engine):
    if not engine:
        for l in lines:
            yield l, l['id'], os.path.join(TAKES, l['id'] + '.wav'), 1.2
        return
    from common import direction_for, load_direction
    folder = os.path.join(ENGINES, engine)
    direction = load_direction()
    by_id = {l['id']: l for l in lines}
    for f in sorted(os.listdir(folder)):
        m = re.match(r'(.+)_(\d+)\.wav$', f)
        if not m or m.group(1) not in by_id:
            continue
        l = by_id[m.group(1)]
        d = direction_for(l, direction)
        slow = 1.2 * max(1.0, float(d.get('pace', 1.0))) + (0.6 if '[' in d.get('tagged', '') else 0.0)
        yield l, f[:-4], os.path.join(folder, f), slow


def main():
    args = sys.argv[1:]
    max_wer = float(args[args.index('--max-wer') + 1]) if '--max-wer' in args else 0.3
    engine = args[args.index('--engine') + 1] if '--engine' in args else None
    import whisper
    model = whisper.load_model(WHISPER, device='cuda')
    lines = json.load(open(os.path.join(CACHE, 'lines.json'), encoding='utf8'))
    only = set(args[args.index('--ids') + 1].split(',')) if '--ids' in args else None  # check just these lines
    if only:
        lines = [l for l in lines if l['id'] in only]
    report, failed = [], 0
    for l, take, p, slow in takes_for(lines, engine):
        if not os.path.exists(p):
            continue
        a, sr = sf.read(p, dtype='float32')
        if sr != 16000:
            from scipy.signal import resample_poly
            a = resample_poly(a, 16000, sr).astype(np.float32)
        hyp = model.transcribe(a, language='en', fp16=True)['text'].strip()
        ref = spoken(l['text'])
        e = wer(ref, hyp)
        dur = len(a) / 16000
        n = max(1, len(words(ref)))
        pace = dur / n  # seconds per word
        bad = e > max_wer or pace > slow or pace < 0.18
        report.append({'id': l['id'], 'take': take, 'who': l['who'], 'text': l['text'], 'hyp': hyp, 'wer': round(e, 3), 'pace': round(pace, 2), 'ok': not bad})
        if bad:
            failed += 1
            print(f"FAIL {take} wer={e:.2f} pace={pace:.2f}\n   ref: {ref}\n   got: {hyp}", flush=True)
            if '--keep' not in args:
                os.remove(p)
    out = os.path.join(ENGINES, engine, 'qa.json') if engine else os.path.join(CACHE, 'qa.json')
    if only and os.path.exists(out):  # keep the earlier results of the other lines
        report = [r for r in json.load(open(out, encoding='utf8')) if r['id'] not in only] + report
    json.dump(report, open(out, 'w', encoding='utf8'), indent=1, ensure_ascii=False)
    ok = len(report) - failed
    mean = np.mean([r['wer'] for r in report]) if report else 0
    print(f'QA: {ok}/{len(report)} takes pass, mean WER {mean:.3f}', flush=True)


if __name__ == '__main__':
    main()
