# Makes one voice from a written description (Qwen3-TTS VoiceDesign, Apache 2.0) and says a sample with it, a few tries
import json, sys, time, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
key = sys.argv[1]; who, how = json.load(open('voice-work/designs.json'))[key]; text = json.load(open('voice-work/samples.json'))[who]
torch.set_num_threads(4); t = time.time()
m = Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign', device_map='cpu', dtype=torch.float32); print('loaded', round(time.time() - t))
for n in range(2):
    torch.manual_seed(11 + n); t = time.time(); w, sr = m.generate_voice_design(text=text if isinstance(text, str) else text[n], language='English', instruct=how); sf.write(f'out/{key}-{n + 1}.wav', w[0], sr); print(key, n, 'seconds of sound', round(len(w[0])/sr, 1), 'took', round(time.time() - t))
