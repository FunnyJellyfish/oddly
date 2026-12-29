# Records the story's lines, each character always in the same voice: a clone of the picked sample. Every line is checked by speech recognition and made again if words are missing
import sys, json, re, time, hashlib, difflib, torch, numpy as np, soundfile as sf, os
from qwen_tts import Qwen3TTSModel
from transformers import pipeline
who, part, parts = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); V = json.load(open('voice-work/cast.json')); L = json.load(open('voice-work/lines.json'))
mine = [x for w in who for x in L if x[0] == w and w in V]; mine.sort(key=lambda x: (x[0], -len(x))); mine = mine[part::parts]
ONE = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TEN = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split()
def num(m):
    n = int(m.group().replace(',', '')); return 'twelve hundred' if n == 1200 else 'a hundred' if n == 100 else ONE[n] if n < 20 else TEN[n//10] + ('-' + ONE[n % 10] if n % 10 else '') if n < 100 else m.group()
def clock(m): h, q = int(m.group(1)), int(m.group(2)); return ONE[h] + ' ' + ('oh ' + ONE[q] if q < 10 else num(re.match(r'\d+', str(q))))
def spoken(s):
    for a, b in [(r'Stephen Stubborn', 'Steffen Stoo-born'), (r'Stephen', 'Steffen'), (r'[Ss]tū-born', 'Stoo-born'), (r'“Stu,”', 'Stoo,'), (r'“Born,”', 'Born,'), (r'[“”]', ''), ('’', "'"), (r'\bTO 4', 'to four'), (r'\.\.\.', '.'), (r'(\d+)¢', r'\1 cents')]: s = re.sub(a, b, s)
    s = re.sub(r'(\d+):(\d\d)', clock, s); return re.sub(r'\d[\d,]*\d|\d', num, s)
FRENCH = dict(this='zees', that='zat', the='ze', they='zey', these='zeez', there='zere', then='zen', than='zan', them='zem', their='zair', **{'is': 'eez', 'it': 'eet', 'if': 'eef'}, have="'ave", has="'as", had="'ad", he="'ee", his="'eez", heard="'eard", hungry="'ungry", half="'alf", never='nevair', ever='evair', three='zree', nothing='nuzzing', everything='everyzing', thing='zing', months='monz', month='monz', both='boze', ignore='eegnore', improved='eemproved', building='beelding', will='weel', office='offeece', simple='seemple', receive='riceive', different='deefferent', with_='wiz', gets='gets', feature='feetchure', others='ozers', other='ozer', everyone='evairyone', give='geeve', did='deed', minutes='meenutes', decided='deecided', decision='deeceezion', working='wairking', sandwich='sandweech', bite='bite', ceiling='seeling', kinds='kinds', opinions='opinions', hat="'at", people='peepol', needs='needs', **{'with': 'wiz'})
def french(s): return re.sub(r"[A-Za-z']+", lambda m: (lambda w, r: r if w == w.lower() else r[0].upper() + r[1:] if r[0] != "'" else "'" + r[1].upper() + r[2:])(m.group(), FRENCH[m.group().lower()]) if m.group().lower() in FRENCH else m.group(), s)
WORDS = {'stefan': 'steffen', 'stephen': 'steffen', 'steven': 'steffen', 'stew': 'stoo', 'stu': 'stoo', 'ok': 'okay', "o'clock": 'oclock', 'percent': 'percent', 'dont': 'do not', 'its': 'it is', 'im': 'i am', 'cant': 'cannot', 'didnt': 'did not', 'thats': 'that is', 'ive': 'i have', 'whats': 'what is'}
def bare(s):
    s = re.sub(r'(\d+):(\d\d)', clock, s.replace('’', "'")); s = re.sub(r'\$(\d+)', r'\1 dollar', s); s = re.sub(r'(\d+)¢', r'\1 cents', s); s = re.sub(r'\.(\d\d)\b', r' \1 cents', s); s = re.sub(r'\d[\d,]*\d|\d', num, s).lower(); s = re.sub(r"[^a-z ]", '', s.replace('-', ' ')).split(); return ' '.join(WORDS.get(w, w) for w in s).replace('stooborn', 'stoo born')
def tidy(w, sr):                                                        # cut silence at both ends, same loudness for every line
    w = np.asarray(w, dtype=np.float32); n = sr//100; e = np.sqrt([np.mean(w[i:i + n]**2) for i in range(0, len(w) - n, n)]); on = np.where(e > max(.006, e.max()*.03))[0]
    if len(on): w = w[max(0, on[0]*n - int(.03*sr)):min(len(w), (on[-1] + 1)*n + int(.10*sr))]
    e = np.sqrt([np.mean(w[i:i + n]**2) for i in range(0, max(1, len(w) - n), n)]); r = np.sqrt(np.mean(e[e > e.max()*.15]**2)); w = w*min(.1/r, .92/abs(w).max()); f = int(.012*sr); w[:f] *= np.linspace(0, 1, f); f = int(.05*sr); w[-f:] *= np.linspace(1, 0, f); return w
torch.set_num_threads(4); m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-Base', device_map='cpu', dtype=torch.float32); hear = pipeline('automatic-speech-recognition', 'openai/whisper-small.en'); P = {}
os.makedirs('out', exist_ok=True)
for x in mine:
    w, line = x[0], x[2:]; c = V[w]; say = c.get('say', {}).get(line) or (french(spoken(line)) if c.get('accent') else spoken(line))
    if w not in P: P[w] = m.create_voice_clone_prompt(ref_audio=c['ref'], ref_text=c['text'])
    best = None
    for n in range(4):
        torch.manual_seed(100 + n*17); t = time.time(); a, sr = m.generate_voice_clone(text=say, language=c.get('lang', 'English'), voice_clone_prompt=P[w]); a = tidy(a[0], sr); secs = len(a)/sr; got = hear({'raw': __import__('librosa').resample(a, orig_sr=sr, target_sr=16000), 'sampling_rate': 16000}, return_timestamps=True)['text']
        x1, x2 = bare(say).split(), bare(got).split(); ok = difflib.SequenceMatcher(None, ''.join(x1), ''.join(x2)).ratio(); slow = secs/(.35 + len(say)*.066); score = ok - max(0, slow - 1.5)*.4 - max(0, .55 - slow)*.8
        if best is None or score > best[0]: best = (score, a, ok, slow, got)
        if ok > .97 and .55 < slow < 1.6: break
    h = hashlib.sha1(x.encode()).hexdigest()[:12]; sf.write(f'out/{h}.wav', best[1], sr); print('LINE', h, w, 'match %.2f pace %.2f secs %.1f tries %d' % (best[2], best[3], len(best[1])/sr, n + 1), '|', line, '|', best[4].strip(), flush=True)
