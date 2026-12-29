# Tries for Vincenzo: a calm Italian. Each voice speaks Italian first and then reads English, so the accent is a real one
import sys, time, gc, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
who, seed = map(int, sys.argv[1].split(':'))
IT = "Ciao. Sono Vincenzo. I miei capelli brillano da soli. Sono nati così. Io ho fatto la pasta. Lui ha fatto i robot. Non è perso. Sta cenando. I miei capelli stanno benissimo, grazie."
EN = {'plain': "Ciao. I am Vincenzo. My hair shines by itself. It was born this way. I made pasta. He made robots. That takes eleven minutes. I do it by waking up. The robot is not lost. It is having dinner. My hair is fine.",
      'light': "Ciao. I am Vincenzo. My 'air shines by itself. Eet was born dis way. I made pasta. 'E made robots. Dat takes eleven minutes. I do eet by waking up. De robot is not lost. Eet is 'aving dinner. My 'air is fine."}
WHO = ["An Italian man from Naples, forty-eight. Warm, deep, velvety baritone. Relaxed and unhurried, a small smile in the voice, completely at ease. Native Italian speaker. Clear studio recording.",
       "An Italian man, late forties, low smooth voice like a late-night radio host in Rome. Slow, charming, amused, never in a hurry. Native Italian speaker with an open, musical melody. Clear studio recording.",
       "An Italian man in his forties, sunny and friendly medium-low voice, a generous host at his own kitchen table. Easygoing, gently musical, warm laugh behind the words. Native Italian speaker. Clear studio recording."]
torch.set_num_threads(4); load = lambda n: Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-' + n, device_map='cpu', dtype=torch.float32)
def keep(name, w, sr, t): sf.write(f'out/{name}.wav', w[0], sr); print('MADE', name, 'seconds', round(len(w[0])/sr, 1), 'took', round(time.time() - t), flush=True)
m = load('VoiceDesign'); torch.manual_seed(seed); t = time.time(); w, sr = m.generate_voice_design(text=IT, language='Italian', instruct=WHO[who]); keep(f'i{who}{seed}-ref', w, sr, t); ref = (w[0], sr); del m; gc.collect(); m = load('Base'); p = m.create_voice_clone_prompt(ref_audio=ref, ref_text=IT)
for lang, lev in (('English', 'light'), ('Italian', 'light'), ('Italian', 'plain')):
    torch.manual_seed(5); t = time.time(); w, sr = m.generate_voice_clone(text=EN[lev], language=lang, voice_clone_prompt=p); keep(f'i{who}{seed}-{lang[:2].lower()}-{lev}', w, sr, t)
