# how much a folder of wavs sounds like Stephen Stubborn (speaker verification, 1 = same voice). python like.py <folder of wavs>
import sys, glob, json, struct, subprocess, numpy as np, torch, librosa
from transformers import AutoFeatureExtractor, WavLMForXVector
F = AutoFeatureExtractor.from_pretrained('microsoft/wavlm-base-plus-sv'); M = WavLMForXVector.from_pretrained('microsoft/wavlm-base-plus-sv').eval()
def voice(w):
    with torch.no_grad(): e = M(**F(w[:16000*8], sampling_rate=16000, return_tensors='pt')).embeddings[0]
    return torch.nn.functional.normalize(e, dim=0).numpy()
def lines(who, k=24):
    out = []
    for f in sorted(glob.glob('vision/story*.voices')):
        b = open(f, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; n = n if n <= len(b) else struct.unpack('>I', b[:4])[0]
        for key, (at, size, _) in json.loads(b[4:4 + n]).items():
            if key.startswith(who) and size > 24000: out.append(b[4 + n + at:4 + n + at + size])
    out = out[::max(1, len(out)//k)][:k]
    return [voice(np.frombuffer(subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', '-', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], input=a, capture_output=True, check=True).stdout, np.float32).copy()) for a in out]
def pitch(w): f, v, _ = librosa.pyin(w, fmin=60, fmax=350, sr=16000, frame_length=1024); f = f[v]; return (float(np.median(f)), float(np.std(12*np.log2(f/np.median(f))))) if len(f) else (0, 0)
B = lines('b|'); me = np.mean(B, 0); me /= np.linalg.norm(me); S = [x for w in ['p|', 'v|'] for x in lines(w, 8)]
print('LIKE his own lines %.3f, the others %.3f' % (np.mean([x @ me for x in B]), np.mean([x @ me for x in S]) if S else 0))
W = [librosa.load(f, sr=16000)[0] for f in sorted(glob.glob(sys.argv[1] + '/*.wav'))]; L = [float(voice(w) @ me) for w in W]; P = [pitch(w) for w in W]
print('LIKE these %.3f' % np.mean(L), ' '.join('%.2f' % x for x in L), '| pitch %.0f Hz, moves %.1f semitones' % (np.mean([p[0] for p in P]), np.mean([p[1] for p in P])))
