# How French does it sound? Measured, since nobody here can listen: which language two language detectors hear, how "th", "h" and "r" come out, and the words
import sys, glob, json, torch, librosa, numpy as np, traceback
from transformers import WhisperForConditionalGeneration, WhisperProcessor, Wav2Vec2ForCTC, Wav2Vec2FeatureExtractor, AutoModelForAudioClassification, AutoFeatureExtractor
from huggingface_hub import hf_hub_download
W = 'openai/whisper-small'; wp = WhisperProcessor.from_pretrained(W); wm = WhisperForConditionalGeneration.from_pretrained(W); tid = lambda l: wp.tokenizer.convert_tokens_to_ids(f'<|{l}|>')
R = 'facebook/wav2vec2-lv-60-espeak-cv-ft'; fe = Wav2Vec2FeatureExtractor.from_pretrained(R); pm = Wav2Vec2ForCTC.from_pretrained(R); V = {v: k for k, v in json.load(open(hf_hub_download(R, 'vocab.json'))).items()}
M = 'facebook/mms-lid-126'; mf = AutoFeatureExtractor.from_pretrained(M); mm = AutoModelForAudioClassification.from_pretrained(M); ML = mm.config.id2label
for f in sorted(sum([glob.glob(a) for a in sys.argv[1:]], [])):
    try:
        a, _ = librosa.load(f, sr=16000); x = wp(a, sampling_rate=16000, return_tensors='pt').input_features
        with torch.no_grad():
            lg = wm(x, decoder_input_ids=torch.tensor([[wp.tokenizer.convert_tokens_to_ids('<|startoftranscript|>')]])).logits[0, -1]; langs = list(wm.generation_config.lang_to_id.values()); pr = lg[langs].softmax(0); P = {k: float(pr[langs.index(v)]) for k, v in wm.generation_config.lang_to_id.items()}
            words = wp.batch_decode(wm.generate(x, language='en', task='transcribe', max_new_tokens=200), skip_special_tokens=True)[0]
            q = mm(**mf(a, sampling_rate=16000, return_tensors='pt')).logits[0].softmax(0); Q = sorted(((round(float(v), 2), ML[i]) for i, v in enumerate(q)), reverse=True)[:3]
            ids = pm(fe(a, sampling_rate=16000, return_tensors='pt').input_values).logits.argmax(-1)[0].tolist()
        o = []; last = None
        for i in ids:
            if i != last and not V[i].startswith('<'): o.append(V[i])
            last = i
        c = lambda *s: sum(o.count(k) for k in s)
        f0 = librosa.yin(a, fmin=60, fmax=400, sr=16000); e = librosa.feature.rms(y=a, hop_length=512)[0]; k = min(len(f0), len(e)); f0 = f0[:k][e[:k] > .02]
        print('ACCENT', f.split('/')[-1], '| whisper fr %.2f it %.2f en %.2f' % (P['<|fr|>'], P['<|it|>'], P['<|en|>']), '| mms', Q, '| th', c('ð', 'θ'), 'z', c('z'), 'h', c('h'), 'R', c('ʁ', 'ʀ', 'r'), 'ɹ', c('ɹ', 'ɚ', 'ɑːɹ', 'ɔːɹ'), '| pitch', int(np.median(f0)), 'secs', round(len(a)/16000, 1)); print('WORDS', f.split('/')[-1], '|', words.strip()); print('SOUNDS', f.split('/')[-1], '|', ' '.join(o)[:420], flush=True)
    except Exception: traceback.print_exc()
