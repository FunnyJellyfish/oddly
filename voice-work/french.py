# Tries for a real French accent: a voice designed speaking French, then reading English, with the words written more and more the way they sound
import sys, time, gc, torch, soundfile as sf
from qwen_tts import Qwen3TTSModel
mode, seed, wants = sys.argv[1].split(':'); seed = int(seed)
TEXT = {
 'plain': "Steffen Stoo-born. Stoo, as in stew. Born, as in born stubborn. I run this company. I have never been wrong. This is my office. This is my clock. The sword has opinions. Ignore the sword.",
 'light': "Steffen Stoo-born. Stoo, as in stew. Born, as in born stubborn. I run zis company. I 'ave never been wrong. Zis is my office. Zis is my clock. Ze sword 'as opinions. Ignore ze sword.",
 'thick': "Stéfène Stoû-borne. Stoû, az een stoû. Borne, az een borne stoubborne. Aïe reun zees compagnie. Aïe 'ave névère bîne ronngue. Zees eez maïe offeece. Zees eez maïe cloque. Zeu sorde 'az opinionne. Eegnore zeu sorde.",
 'mid': "Steffen Stoo-born. Stoo, as in stew. Born, as in born stubborn. I run zees company. I 'ave nevair been wrong. Zees eez my offeece. Zees eez my clock. Ze sword 'as opinions. Eegnore ze sword." }
WHO = ["Homme français d'une cinquantaine d'années, voix de baryton très grave et profonde. Débit lent, sérieux, froid, absolument sûr de lui, comme un patron qui énonce des faits. Accent parisien, r bien roulés dans la gorge. Jamais drôle, jamais excité. Enregistrement de studio.",
       "A Frenchman from Paris, about fifty, with a very heavy French accent. Very deep, resonant baritone. Throaty French r, melody of a native French speaker who learned English late. Slow, stern, dignified, completely serious. Clear studio recording."]
FR = "Je dirige cette entreprise. Je n'ai jamais eu tort. Voici mon bureau, et voici mon horloge. L'épée a des opinions. Ignorez l'épée. Dix minutes de retard, tous les jours. Dix excellentes minutes."
OLD = "A Frenchman in his early forties speaking English with a clear French accent. Deep resonant baritone. Slow, flat, total certainty and complete calm, like a chief executive reading out facts. Short pauses after every sentence. Completely deadpan, never excited, never joking. Clear studio recording."
torch.set_num_threads(4); load = lambda n: Qwen3TTSModel.from_pretrained('Qwen/Qwen3-TTS-12Hz-1.7B-' + n, device_map='cpu', dtype=torch.float32)
L = {'en': 'English', 'fr': 'French'}
def keep(name, w, sr, t): sf.write(f'out/{name}.wav', w[0], sr); print('MADE', name, 'seconds', round(len(w[0])/sr, 1), 'took', round(time.time() - t), flush=True)
# a deep voice we already have is taught to speak French first. Reading English after that, it keeps the French mouth
import librosa, numpy as np
SRC = {'0': ('voice-out/b1-2.wav', 1), '1': ('voice-out/b2-2.wav', 1)}; import json; B = json.load(open('voice-work/samples.json'))['b']
m = load('Base'); f, k = SRC[mode[1]]; p = m.create_voice_clone_prompt(ref_audio=f, ref_text=B[k])
torch.manual_seed(seed); t = time.time(); w, sr = m.generate_voice_clone(text=FR, language='French', voice_clone_prompt=p); keep(f'x{mode[1]}{seed}-ref', w, sr, t); p = m.create_voice_clone_prompt(ref_audio=(w[0], sr), ref_text=FR)
for x in wants.split(','):
    lang, lev = x.split('-'); torch.manual_seed(5); t = time.time(); w, sr = m.generate_voice_clone(text=TEXT[lev], language=L[lang], voice_clone_prompt=p); keep(f'x{mode[1]}{seed}-{x}', w, sr, t)
