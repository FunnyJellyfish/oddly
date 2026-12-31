# Says test sentences with a trained voice, and checks them by speech recognition. python hear.py inference.pt <out folder>
import sys, json, re, time, difflib, os, torch, numpy as np, soundfile as sf
from tiny_voca.infer import load_model, speak_text
from tiny_voca.text import set_frontend
from transformers import pipeline
sys.path.insert(0, 'voice-work'); T = [l.strip() for l in open('voice-work/test.txt') if l.strip()]; out = sys.argv[2]; os.makedirs(out, exist_ok=True); set_frontend('own')
m = load_model(sys.argv[1], check_frontend=False); hear = pipeline('automatic-speech-recognition', 'openai/whisper-small.en'); import librosa
bare = lambda s: re.sub(r'[^a-z ]', '', s.lower().replace('-', ' ')).split(); tot = 0
for i, t in enumerate(T):
    a = time.time(); w, _ = speak_text(m, t, 'M2'); a = time.time() - a; w = w.numpy(); sf.write(f'{out}/{i:02d}.wav', w, 24000)
    got = hear({'raw': librosa.resample(w, orig_sr=24000, target_sr=16000), 'sampling_rate': 16000}, return_timestamps=True)['text']; ok = difflib.SequenceMatcher(None, ''.join(bare(t)), ''.join(bare(got))).ratio(); tot += ok
    print('HEAR %02d match %.2f secs %.1f took %.2f | %s | %s' % (i, ok, len(w)/24000, a, t, got.strip()), flush=True)
print('MATCH', tot/len(T))
