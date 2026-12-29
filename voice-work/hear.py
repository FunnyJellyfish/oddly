# Writes down what the samples say, as words and as sounds, to check names without ears
import sys, glob, re, torch, librosa
from transformers import pipeline
from huggingface_hub import hf_hub_download
import json
wh = pipeline('automatic-speech-recognition', 'openai/whisper-small.en'); from transformers import Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor
R = 'facebook/wav2vec2-lv-60-espeak-cv-ft'; fe = Wav2Vec2FeatureExtractor.from_pretrained(R); pm = Wav2Vec2ForCTC.from_pretrained(R); V = {v: k for k, v in json.load(open(hf_hub_download(R, 'vocab.json'))).items()}
for f in sorted(glob.glob(sys.argv[1])):
    a, _ = librosa.load(f, sr=16000); ids = pm(fe(a, sampling_rate=16000, return_tensors='pt').input_values).logits.argmax(-1)[0].tolist(); o = []; last = None
    for i in ids:
        if i != last and not V[i].startswith('<'): o.append(V[i])
        last = i
    print('HEARD', f, '|', wh({'raw': a, 'sampling_rate': 16000}, return_timestamps=True)['text'].strip()); print('SOUNDS', f, '|', ' '.join(o)[:400])
