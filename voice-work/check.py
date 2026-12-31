# listens to the sentences with speech recognition. python check.py <folder of wavs>
import sys, glob, re, difflib, librosa; from transformers import pipeline
T = [l.strip() for l in open('voice-work/test.txt') if l.strip()]; hear = pipeline('automatic-speech-recognition', 'openai/whisper-small.en'); bare = lambda s: ''.join(re.sub(r'[^a-z]', '', s.lower())); tot = 0
for f, t in zip(sorted(glob.glob(sys.argv[1] + '/*.wav')), T):
    w, _ = librosa.load(f, sr=16000); got = hear({'raw': w, 'sampling_rate': 16000}, return_timestamps=True)['text']; ok = difflib.SequenceMatcher(None, bare(t), bare(got)).ratio(); tot += ok; print('HEARD %.2f |' % ok, t, '|', got.strip(), flush=True)
print('MATCH', tot/len(T))
