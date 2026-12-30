# Makes one side character's voice from a written description (Qwen3-TTS VoiceDesign, Apache 2.0), three tries, and checks what is heard
import json, sys, torch, numpy as np, soundfile as sf
from qwen_tts import Qwen3TTSModel
from transformers import pipeline
key = sys.argv[1]; how, text = json.load(open('voice-work/designs2.json'))[key]; torch.set_num_threads(4)
m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32); hear = pipeline('automatic-speech-recognition', 'openai/whisper-small.en')
for n in range(3):
    torch.manual_seed(21 + n); w, sr = m.generate_voice_design(text=text, language='English', instruct=how); x = np.asarray(w[0], dtype=np.float32); sf.write(f'out/{key}-{n + 1}.wav', x, sr); P = []
    for i in range(0, len(x) - 2048, 2048):
        s = x[i:i + 2048]
        if s.std() < .01: continue
        s = s - s.mean(); a = np.correlate(s, s, 'full')[2047:]; lo, hi = sr//500, sr//60; k = lo + a[lo:hi].argmax()
        if a[k] > .45*a[0]: P.append(sr/k)
    print('HEARD', key, n + 1, 'secs %.1f pitch %.0f spread %.0f' % (len(x)/sr, np.median(P), np.std(P)), '|', hear({'raw': __import__('librosa').resample(x, orig_sr=sr, target_sr=16000), 'sampling_rate': 16000})['text'], flush=True)
