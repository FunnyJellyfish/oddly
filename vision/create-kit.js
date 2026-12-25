/* Create your Own! — the parts that don't need a screen: what Qwen is told, the examples it copies from,
   what's too big for it, and how the little page it writes becomes a normal oVision app file.
   A model this small writes ordinary web pages far better than it writes for a made-up API, so that's what it's
   asked for: a title, a few tags and one script, with no styling. PAGE (below) runs that page inside the app's
   sealed frame and passes what it shows on to oVision through the same `ov` object every added app uses. */

/* ---------- examples: the closest one is shown to Qwen as the pattern to follow ---------- */
export const EXAMPLES = {
  count: { words: /\b(count|counter|counts|track|tracker|tally|score ?board|score ?keeper|keep score|log|habit|how many|cups?|water|steps|laps?|points|teams?)\b/i, ask: 'a water cup counter', html: `<title>Water Cups</title>
<h1>Water today</h1>
<div class="big" id="cups"></div>
<div class="row">
<button onclick="change(-1)">−1</button>
<button onclick="change(1)">+1 cup</button>
</div>
<script>
let cups = Number(localStorage.cups || 0);
function show() {
  document.getElementById('cups').textContent = cups + ' 💧';
  localStorage.cups = cups;
}
function change(n) {
  cups = Math.max(0, cups + n);
  beep();
  show();
}
show();
</script>` },
  timer: { words: /\b(timers?|count ?down|stop ?watch|clock|minutes?|seconds?|pomodoro|alarm|interval|breath\w*|workout|exercise|metronome|time)\b/i, ask: 'a tea timer', html: `<title>Tea Timer</title>
<h1>Tea timer</h1>
<div class="big" id="time"></div>
<div class="row">
<button onclick="begin(120)">Green 2 min</button>
<button onclick="begin(240)">Black 4 min</button>
<button onclick="halt()">Stop</button>
</div>
<script>
let left = 0, tick = null;
function show() {
  const s = left % 60;
  document.getElementById('time').textContent = Math.floor(left / 60) + ':' + (s < 10 ? '0' : '') + s;
}
function begin(seconds) {
  clearInterval(tick);
  left = seconds;
  show();
  tick = setInterval(() => {
    left--;
    show();
    if (left <= 0) { halt(); beep(880, 1); alert('Tea is ready!'); }
  }, 1000);
}
function halt() {
  clearInterval(tick);
  left = 0;
  show();
}
show();
</script>` },
  quiz: { words: /\b(quiz|trivia|questions?|flash ?cards?|facts?|learn|study|spelling|vocabulary|words?|practice|math|multiplication|times tables?|capitals?|spanish|french|language|riddles?|hangman)\b/i, ask: 'a quiz about animals', html: `<title>Animal Quiz</title>
<h1 id="question"></h1>
<div class="grid" id="answers"></div>
<p id="score"></p>
<script>
const quiz = [
  { q: 'Which animal is the tallest?', a: ['Giraffe', 'Elephant', 'Horse'], right: 'Giraffe' },
  { q: 'How many legs does a spider have?', a: ['6', '8', '10'], right: '8' },
  { q: 'Which bird cannot fly?', a: ['Eagle', 'Owl', 'Penguin'], right: 'Penguin' }
];
let i = 0, score = 0;
function show() {
  if (i >= quiz.length) {
    document.getElementById('question').textContent = 'You got ' + score + ' of ' + quiz.length + '!';
    document.getElementById('answers').innerHTML = '<button onclick="again()">Play again</button>';
    return;
  }
  document.getElementById('question').textContent = quiz[i].q;
  document.getElementById('answers').innerHTML = quiz[i].a.map(x => '<button onclick="pick(this.textContent)">' + x + '</button>').join('');
  document.getElementById('score').textContent = 'Score ' + score;
}
function pick(x) {
  if (x === quiz[i].right) { score++; beep(880); alert('Right!'); }
  else { beep(200); alert('It was ' + quiz[i].right); }
  i++;
  show();
}
function again() { i = 0; score = 0; show(); }
show();
</script>` },
  list: { words: /\b(lists?|to-?dos?|shopping|groceries|grocery|chores?|packing|check ?lists?|notes?|remember|reminders?|journal|diary|plan|planner|ideas)\b/i, ask: 'a packing list', html: `<title>Packing List</title>
<h1>Packing list</h1>
<div class="row">
<input id="item" placeholder="New item">
<button onclick="add()">Add</button>
</div>
<div id="list"></div>
<script>
let items = JSON.parse(localStorage.items || '[{"name":"Socks","done":false}]');
function show() {
  document.getElementById('list').innerHTML = items.map((x, i) =>
    '<button onclick="toggle(' + i + ')">' + (x.done ? '✅ ' : '⬜ ') + x.name + '</button>').join('');
  localStorage.items = JSON.stringify(items);
}
function add() {
  const box = document.getElementById('item');
  if (!box.value) return;
  items.push({ name: box.value, done: false });
  box.value = '';
  beep();
  show();
}
function toggle(i) {
  items[i].done = !items[i].done;
  beep();
  show();
}
show();
</script>` },
  calc: { words: /\b(calculators?|calculate|convert\w*|tip|bill|split|percent\w*|celsius|fahrenheit|inches|miles|kilomet\w*|pounds|age|interest|discount|cost|price|budget|sliders?|mixer|bmi|area)\b/i, ask: 'a pizza party calculator', html: `<title>Pizza Party</title>
<h1>How many pizzas?</h1>
<div class="row">
<label>People <input id="people" type="number" value="8"></label>
<label>Slices each <input id="slices" type="number" value="3"></label>
</div>
<div class="big" id="result"></div>
<script>
function update() {
  const people = Number(document.getElementById('people').value);
  const slices = Number(document.getElementById('slices').value);
  const pizzas = Math.ceil(people * slices / 8);
  document.getElementById('result').textContent = pizzas + ' 🍕';
}
document.getElementById('people').oninput = update;
document.getElementById('slices').oninput = update;
update();
</script>` },
  random: { words: /\b(random|dice|die|coin|flip|roll|roller|pick\w*|choose\w*|chooser|spin\w*|wheel|decide\w*|decision|8 ?ball|fortune|generator|surprise|shuffle|draw|name)\b/i, ask: 'a dinner picker', html: `<title>Dinner Picker</title>
<h1>What's for dinner?</h1>
<div class="big" id="result">❓</div>
<button onclick="pick()">Pick one</button>
<script>
const choices = ['🍕 Pizza', '🍣 Sushi', '🌮 Tacos', '🍝 Pasta', '🍔 Burgers', '🥗 Salad'];
let spins = 0;
function pick() {
  spins = 10;
  spin();
}
function spin() {
  const choice = choices[Math.floor(Math.random() * choices.length)];
  document.getElementById('result').textContent = choice;
  beep(500);
  spins--;
  if (spins > 0) setTimeout(spin, 100);
}
</script>` },
  sound: { words: /\b(piano|drums?|sounds?|music\w*|notes? player|instrument|xylophone|keyboard|soundboard|beat|melody|song|synth\w*|bells?)\b/i, ask: 'a bell player', html: `<title>Bells</title>
<h1>Bells</h1>
<div class="grid" id="bells"></div>
<script>
const bells = [
  { name: '🔔 Low', note: 262 }, { name: '🔔 Middle', note: 330 }, { name: '🔔 High', note: 392 },
  { name: '🔔 Top', note: 523 }
];
document.getElementById('bells').innerHTML = bells.map((b, i) =>
  '<button onclick="play(' + i + ')">' + b.name + '</button>').join('');
function play(i) {
  beep(bells[i].note, 0.5);
}
</script>` },
  tap: { words: /\b(game|games|whack|mole|moles|memory|match|matching|tap|taps|tapping|reaction|reflex\w*|simon|tic ?tac ?toe|rock paper|guess|guessing|clicker|puzzle|catch|pop|fast|quick)\b/i, ask: 'a game where you tap the star', html: `<title>Star Tap</title>
<p class="how">Tap the star before it jumps. You have 20 seconds.</p>
<p id="info"></p>
<div class="grid" id="board"></div>
<script>
let score = 0, left = 0, star = 0, tick = null;
function show() {
  document.getElementById('info').textContent = 'Score ' + score + '   Time ' + left;
  let html = '';
  for (let i = 0; i < 9; i++) html += '<button onclick="hit(' + i + ')">' + (i === star ? '⭐' : '·') + '</button>';
  document.getElementById('board').innerHTML = html;
}
function startGame() {
  score = 0;
  left = 20;
  star = 4;
  clearInterval(tick);
  tick = setInterval(second, 1000);
  show();
}
function second() {
  left--;
  star = Math.floor(Math.random() * 9);
  show();
  if (left <= 0) { clearInterval(tick); gameOver(score); }
}
function hit(i) {
  if (i === star) { score++; beep(880); star = Math.floor(Math.random() * 9); }
  else beep(200);
  show();
}
</script>` },
  action: { words: /\b(snake|flappy|jump\w*|run|runner|dodge|fly\w*|bird|race|racing|shoot\w*|asteroids?|pong|breakout|bricks?|paddle|bounc\w*|space ?ship|platformer|dino|falling)\b/i, ask: 'a game where a frog jumps over logs', html: `<title>Frog Jump</title>
<p class="how">Tap to jump over the logs.</p>
<canvas id="c" width="600" height="300"></canvas>
<script>
const c = document.getElementById('c').getContext('2d');
let y, vy, log, speed, score, playing = false;
function startGame() {
  y = 240; vy = 0; log = 600; speed = 5; score = 0;
  playing = true;
  loop();
}
function loop() {
  if (!playing) return;
  vy += 0.8;
  y = Math.min(240, y + vy);
  log -= speed;
  if (log < -30) { log = 600; score++; speed += 0.3; beep(700); }
  c.fillStyle = '#123';
  c.fillRect(0, 0, 600, 300);
  c.fillStyle = 'white';
  c.font = '24px sans-serif';
  c.fillText('Score ' + score, 20, 34);
  c.font = '40px sans-serif';
  c.fillText('🐸', 80, y + 40);
  c.fillText('🪵', log, 280);
  if (log > 50 && log < 115 && y > 200) { playing = false; gameOver(score); return; }
  requestAnimationFrame(loop);
}
document.addEventListener('click', () => {
  if (playing && y === 240) { vy = -14; beep(400); }
});
</script>` },
};
const ORDER = ['action', 'sound', 'quiz', 'calc', 'timer', 'list', 'tap', 'random', 'count'];
// the kind of app an idea sounds like. A tie goes to the more particular kind
export function kindOf(idea) {
  let best = 'count', top = 0;
  for (const k of ORDER) { const n = (idea.match(new RegExp(EXAMPLES[k].words.source, 'gi')) || []).length; if (n > top) { top = n; best = k; } }
  if (!top) best = 'random';
  if (/\bgame\b/i.test(idea) && !['action', 'tap', 'quiz'].includes(best)) best = 'tap';
  return best;
}
export const isGame = idea => /\b(game|play|snake|flappy|whack|pong|breakout|tic ?tac ?toe|rock paper|memory match|reaction|simon|hangman)\b/i.test(idea);

export const SYSTEM = `You write tiny apps. Reply with one small web page: a <title>, a few tags, then one <script>. Nothing else.
- It is already styled. Do not write CSS or <style>.
- Everything fits on one screen, with at most 12 buttons.
- People only tap. There is no mouse and no keyboard shortcut.
- No internet, images, libraries or sound files. Use emoji for pictures.
- beep(pitch, seconds) makes a sound. alert(text) shows a message. localStorage keeps data.
- A game has <p class="how"> with the rules, a function startGame(), and calls gameOver(score) when it ends.
- Every button must work, and the code must be complete.`;

export function messages(idea, { kind = kindOf(idea), shots = 1 } = {}) {
  const ks = [kind, ...ORDER.filter(k => k !== kind)].slice(0, shots).reverse(), out = [{ role: 'system', content: SYSTEM }];
  for (const k of ks) out.push({ role: 'user', content: 'Make ' + EXAMPLES[k].ask }, { role: 'assistant', content: EXAMPLES[k].html });
  out.push({ role: 'user', content: askOf(idea) });
  return out;
}
export const askOf = idea => { const t = idea.trim().replace(/^(?:(?:can|could) you |please |i (?:want|need|would like) (?:you to )?)*(?:to )?(?:make|build|create|code|write|give)?\s*(?:me |us )?/i, '').replace(/[.!?\s]+$/, ''); return 'Make ' + (/^(an?|the|my|some)\b/i.test(t) ? t : 'an app: ' + t); };
// it can only start with a title and must finish its script, so there's no chat around the page
export const GRAMMAR = `root ::= "<title>" [^<\\n]{2,22} "</title>\\n" any
any ::= [\\t\\n\\x20-\\U0010FFFF]*`;
