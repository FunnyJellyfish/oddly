# Turns Stubborn's recorded lines into training features for tiny-voca (voice slot M2). python prep.py <recordings folder> <features folder>
import sys, json, re, struct, glob, hashlib, math, io, subprocess, random, os
from pathlib import Path
from concurrent.futures import ProcessPoolExecutor
import numpy as np, torch, soundfile as sf
from tiny_voca.config import Config
from tiny_voca.prepare import extract
C = Config(); REC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
src = open(Path(__file__).parent/'record.py').read(); ns = {'re': re}                     # the same number words the recordings were made with
exec(src[src.index('ONE ='):src.index('FRENCH =')], ns)
# the same respelling as vision/osiri-speaker.js, so he learns the words the way the phone will hand them to him
def spoken(t):
    t = ns['spoken'](t)
    for a, b in [(r'\bo(?=[A-Z][A-Za-z])', 'oh '), (r'(?i)\bwi-?fi\b', 'why fye'), (r'\bYouTube\b', 'You Tube')]: t = re.sub(a, b, t)
    return t

def stories():
    for f in sorted(glob.glob('vision/*.voices')):
        b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]
        if n > len(b): n = struct.unpack('>I', b[:4])[0]
        for k, (at, size, _) in json.loads(b[4:4 + n]).items():
            if k.startswith('b|'): yield k[2:], ('mp3', b[4 + n + at:4 + n + at + size])
def recordings():
    for f in sorted(REC.rglob('*.json')):
        j = json.loads(f.read_text())
        if j['match'] >= .85 and f.with_suffix('.flac').exists(): yield j['text'], ('flac', str(f.with_suffix('.flac')))

def make(job):
    torch.set_num_threads(1); text, (kind, a) = job; said = spoken(text).strip(); h = hashlib.sha256(said.encode()).hexdigest()
    try:
        if kind == 'mp3': raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', '-', '-f', 'f32le', '-ac', '1', '-ar', '24000', '-'], input=a, capture_output=True, check=True).stdout; w = np.frombuffer(raw, np.float32).copy()
        else: w, sr = sf.read(a, dtype='float32'); assert sr == 24000
        on = np.where(np.abs(w) > .008)[0]; w = w[max(0, on[0] - 1200):on[-1] + 2400]; w *= min(1.5, .1/np.sqrt(np.mean(w[np.abs(w) > .01]**2) + 1e-9)*1.2); w = np.clip(w, -1, 1)
        n = math.ceil(len(w)/C.hop)
        if not 32 <= n <= C.max_frames: return None
        s = extract(w, C); s['speaker'] = C.speakers.index('M2'); (OUT/'all').mkdir(parents=True, exist_ok=True); torch.save(s, OUT/'all'/(h + '.pt'))
        return {'id': h[:16], 'path': f'all/{h}.pt', 'acoustic': C.acoustic_fingerprint, 'text_hash': h, 'text': said, 'speaker': 'M2', 'frames': n, 'provenance': {'origin': kind}}
    except Exception as e: print('skip', text[:60], repr(e)); return None

if __name__ == '__main__':
    J = {}
    for t, a in [*stories(), *recordings()]:
        J.setdefault(spoken(t).strip(), (t, a))
    J = list(J.values())
    if os.environ.get('FEW'): J = J[:int(os.environ['FEW'])]
    with ProcessPoolExecutor(4) as e: rows = [r for r in e.map(make, J, chunksize=8) if r]
    random.Random(5).shuffle(rows); parts = {'validation': rows[:32], 'test': rows[32:48], 'train': rows[48:]}
    for name, l in parts.items():
        l = [{**r, 'record_key': f'0:{i}'} for i, r in enumerate(l)]
        (OUT/f'{name}.jsonl').write_text(''.join(json.dumps(r, ensure_ascii=False) + '\n' for r in l)); (OUT/f'{name}.preparation.json').write_text(json.dumps({'complete': True}))
    print('lines', {k: len(v) for k, v in parts.items()}, 'hours', sum(r['frames'] for r in rows)*C.hop/C.sample_rate/3600)
