/* oSiri's voice: from the voice file to a function that says a sentence. The model and its reader are tiny-voca and dizione
   (voca/, Apache 2.0, by Muhammed Nazeem); the voice in the file was taught from Stephen Stubborn's recorded lines. */
import { readGGUF, TinyVoca } from './voca/tiny-voca.js';
import { fromGGUF } from './voca/dizione/engine.js';
import { utterancesOf, limited } from './voca/text.js';

// names the reader would trip over, spelled the way they sound: "oMusic" is "oh Music", and Stephen Stubborn is very particular about his
const SOUNDS = [[/\bSte(?:ph|v)en Stubborn\b/g, 'Steffen Stoo-born'], [/\bSte(?:ph|f)en\b/g, 'Steffen'], [/\b[Ss]t[uū]-[Bb]orn\b/g, 'Stoo-born'], [/\bo(?=[A-Z][A-Za-z])/g, 'oh '], [/\bWi-?Fi\b/gi, 'why fye'], [/\bYouTube\b/g, 'You Tube']];
export const respell = t => SOUNDS.reduce((s, [a, b]) => s.replace(a, b), t);

export async function makeSpeaker(buffer) {
  const file = readGGUF(buffer), model = new TinyVoca(file), reader = await fromGGUF(file), room = model.config.max_tokens - 12; let n = 0;
  return text => {
    const l = utterancesOf(respell(text), reader, room).map(({ ids, stress }) => limited(model.synthesize(ids, stress, { voice: 'M2', seed: n++ }).audio));
    if (l.length < 2) return l[0] ? Float32Array.from(l[0]) : null;
    const all = new Float32Array(l.reduce((a, x) => a + x.length, 0)); let at = 0; for (const x of l) { all.set(x, at); at += x.length; } return all;
  };
}
