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
  calc: { words: /\b(calculators?|calculate|convert\w*|tip|bill|split|percent\w*|celsius|fahrenheit|inches|miles|kilomet\w*|pounds|age|years? old|old am i|dog years|interest|discount|cost|price|budget|sliders?|mixer|bmi|area)\b/i, ask: 'a pizza party calculator', html: `<title>Pizza Party</title>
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

/* examples for things people ask for by name. These win over the general ones above when their words match */
export const NAMED = {
  clock: { words: /\b(?:digital|world|big|wall|talking|desk|alarm) clock\b|\ba clock\b|^clock$|\bwhat time it is\b/i, ask: 'a clock', html: `<title>Clock</title>
<h1 id="day"></h1>
<div class="big" id="time"></div>
<button onclick="change()">12 or 24 hours</button>
<script>
let full = localStorage.full === 'yes';
function show() {
  const now = new Date();
  document.getElementById('day').textContent = now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  document.getElementById('time').textContent = now.toLocaleTimeString('en-US', { hour12: !full });
}
function change() {
  full = !full;
  localStorage.full = full ? 'yes' : 'no';
  beep();
  show();
}
show();
setInterval(show, 500);
</script>` },
  lines: { words: /\b(jokes?|riddles?|fortune|quotes?|compliments?|affirmations?|facts|advice|excuses?|would you rather|this or that|never have i|truth or dare|conversation|charades|prompts?|ideas for|8 ?ball)\b/i, ask: 'a card deck of questions to ask a friend', html: `<title>Friend Questions</title>
<h1 id="top">Ask a friend</h1>
<h2 id="line">Tap Next for a question</h2>
<button onclick="next()">Next</button>
<p id="place"></p>
<script>
const lines = [
  "What is the best trip you ever took?",
  "Which food could you eat every day?",
  "What made you laugh this week?",
  "If you had a robot, what would it do?",
  "What's a skill you want to learn?",
  "Which animal would you be, and why?"
];
let order = lines.slice().sort(() => Math.random() - 0.5), i = -1;
function next() {
  i++;
  if (i >= order.length) { i = 0; order.sort(() => Math.random() - 0.5); }
  document.getElementById('line').textContent = order[i];
  document.getElementById('place').textContent = (i + 1) + ' of ' + order.length;
  beep(500);
}
</script>` },
  clicker: { words: /\b(clicker|idle game|tycoon|lemonade|shop game|store game|factory)\b/i, ask: 'a pizza clicker game', html: `<title>Pizza Clicker</title>
<h1 id="money"></h1>
<button onclick="bake()" style="font-size:80px;padding:10px 40px">🍕</button>
<div class="row">
<button onclick="buy('hands')" id="hands"></button>
<button onclick="buy('ovens')" id="ovens"></button>
</div>
<script>
let s = JSON.parse(localStorage.s || '{"money":0,"hands":1,"ovens":0}');
function cost(what) { return what === 'hands' ? 15 * s.hands : 40 * (s.ovens + 1); }
function show() {
  document.getElementById('money').textContent = s.money + ' pizzas';
  document.getElementById('hands').textContent = '👋 +1 each tap (' + cost('hands') + ')';
  document.getElementById('ovens').textContent = '🔥 ' + s.ovens + ' ovens, buy one (' + cost('ovens') + ')';
  localStorage.s = JSON.stringify(s);
}
function bake() { s.money += s.hands; beep(600, 0.05); show(); }
function buy(what) {
  const c = cost(what);
  if (s.money < c) { beep(200); alert('You need ' + c); return; }
  s.money -= c;
  s[what]++;
  beep(880, 0.2);
  show();
}
setInterval(() => { if (s.ovens) { s.money += s.ovens; show(); } }, 1000);
show();
</script>` },
  paint: { words: /\b(pixel\w*|paint\w*|draw(?:ing)?|art pad|colou?ring|mosaic|lights out|grid)\b/i, ask: 'a pad for painting tiles', html: `<title>Tile Paint</title>
<div class="grid" id="colors" style="grid-template-columns:repeat(6,1fr)"></div>
<div class="grid" id="tiles" style="grid-template-columns:repeat(8,1fr);gap:4px"></div>
<button onclick="wipe()">Wipe</button>
<script>
const colors = ['red', 'orange', 'yellow', 'green', 'dodgerblue', 'white'];
let color = 'red', tiles = JSON.parse(localStorage.tiles || 'null') || Array(40).fill('#334');
function show() {
  document.getElementById('colors').innerHTML = colors.map(c => '<button onclick="choose(this.id)" id="' + c + '" style="min-height:44px;background:' + c + '">' + (c === color ? '⚫' : ' ') + '</button>').join('');
  document.getElementById('tiles').innerHTML = tiles.map((t, i) => '<button onclick="fill(' + i + ')" style="min-height:46px;padding:0;background:' + t + '"> </button>').join('');
  localStorage.tiles = JSON.stringify(tiles);
}
function choose(c) { color = c; beep(500); show(); }
function fill(i) { tiles[i] = color; beep(700, 0.05); show(); }
function wipe() { tiles = Array(40).fill('#334'); show(); }
show();
</script>` },
  stopwatch: { words: /\bstop ?watch|\blaps?\b/i, ask: 'a stopwatch', html: `<title>Stopwatch</title>
<h1>Stopwatch</h1>
<div class="big" id="time">0.0</div>
<div class="row">
<button onclick="go()">Start</button>
<button onclick="halt()">Stop</button>
<button onclick="lap()">Lap</button>
<button onclick="reset()">Reset</button>
</div>
<p id="laps"></p>
<script>
let time = 0, tick = null, laps = [];
function show() {
  document.getElementById('time').textContent = time.toFixed(1);
  document.getElementById('laps').textContent = laps.join('   ');
}
function go() {
  clearInterval(tick);
  tick = setInterval(() => { time += 0.1; show(); }, 100);
  beep();
}
function halt() { clearInterval(tick); beep(300); }
function lap() { laps.push('Lap ' + (laps.length + 1) + ': ' + time.toFixed(1)); show(); }
function reset() { halt(); time = 0; laps = []; show(); }
show();
</script>` },
  phases: { words: /\b(breath\w*|interval|workout|exercise|routine|meditat\w*|yoga|hiit|tabata|pomodoro|traffic light|brush\w*)\b/i, ask: 'a stretching routine', html: `<title>Stretching</title>
<h1 id="name">Stretching</h1>
<div class="big" id="time">Ready?</div>
<div class="row">
<button onclick="begin()">Start</button>
<button onclick="halt()">Stop</button>
</div>
<script>
const steps = [
  { name: '🙆 Reach up', seconds: 20 },
  { name: '🧎 Touch your toes', seconds: 20 },
  { name: '😌 Rest', seconds: 10 }
];
let i = 0, left = 0, tick = null;
function show() {
  document.getElementById('name').textContent = steps[i].name;
  document.getElementById('time').textContent = left;
}
function begin() {
  clearInterval(tick);
  i = 0;
  left = steps[0].seconds;
  beep();
  show();
  tick = setInterval(second, 1000);
}
function second() {
  left--;
  if (left <= 0) {
    i = (i + 1) % steps.length;
    left = steps[i].seconds;
    beep(880, 0.4);
  }
  show();
}
function halt() {
  clearInterval(tick);
  document.getElementById('time').textContent = 'Stopped';
}
</script>` },
  beat: { words: /\b(metronome|tempo|bpm)\b/i, ask: 'a metronome', html: `<title>Metronome</title>
<h1>Metronome</h1>
<div class="big" id="bpm"></div>
<div class="row">
<button onclick="change(-5)">Slower</button>
<button onclick="change(5)">Faster</button>
<button onclick="toggle()" id="play">Start</button>
</div>
<script>
let bpm = Number(localStorage.bpm || 90), tick = null, beat = 0;
function show() {
  document.getElementById('bpm').textContent = bpm + ' bpm';
  document.getElementById('play').textContent = tick ? 'Stop' : 'Start';
  localStorage.bpm = bpm;
}
function hit() { beep(beat % 4 === 0 ? 1000 : 600, 0.05); beat++; }
function run() { clearInterval(tick); beat = 0; hit(); tick = setInterval(hit, 60000 / bpm); }
function change(n) {
  bpm = Math.max(40, Math.min(200, bpm + n));
  if (tick) run();
  show();
}
function toggle() {
  if (tick) { clearInterval(tick); tick = null; } else run();
  show();
}
show();
</script>` },
  day: { words: /\b(count ?down (?:to|until|till)|days (?:to|until|till|left)|christmas|new year\w*|birthday|halloween|vacation)\b/i, ask: 'a countdown to summer', html: `<title>Summer Countdown</title>
<h1>Time until summer ☀️</h1>
<div class="big" id="days"></div>
<p id="rest"></p>
<button onclick="cheer()">Cheer</button>
<script>
const month = 6, day = 21;
function show() {
  const now = new Date();
  let target = new Date(now.getFullYear(), month - 1, day);
  if (target < now) target = new Date(now.getFullYear() + 1, month - 1, day);
  const s = Math.floor((target - now) / 1000);
  document.getElementById('days').textContent = Math.floor(s / 86400) + ' days';
  document.getElementById('rest').textContent = Math.floor(s / 3600) % 24 + ' hours ' + Math.floor(s / 60) % 60 + ' minutes ' + s % 60 + ' seconds';
}
function cheer() { beep(880, 0.3); alert('Not long now!'); }
show();
setInterval(show, 1000);
</script>` },
  teams: { words: /\b(score ?board|score ?keeper|keep score|two teams|teams)\b/i, ask: 'a scoreboard', html: `<title>Scoreboard</title>
<h1>Scoreboard</h1>
<div class="row">
<div><h2>🔴 Red</h2><span class="big" id="red"></span><button onclick="add('red', 1)">+1</button><button onclick="add('red', -1)">−1</button></div>
<div><h2>🔵 Blue</h2><span class="big" id="blue"></span><button onclick="add('blue', 1)">+1</button><button onclick="add('blue', -1)">−1</button></div>
</div>
<button onclick="reset()">New game</button>
<script>
let score = JSON.parse(localStorage.score || '{"red":0,"blue":0}');
function show() {
  document.getElementById('red').textContent = score.red;
  document.getElementById('blue').textContent = score.blue;
  localStorage.score = JSON.stringify(score);
}
function add(team, n) { score[team] = Math.max(0, score[team] + n); beep(); show(); }
function reset() { score = { red: 0, blue: 0 }; show(); }
show();
</script>` },
  kinds: { words: /\b(mood|moods|feeding|by colou?r|by kind|by type|feelings?|habits?|birds|log)\b/i, ask: 'an app that counts the bugs I see, by kind', html: `<title>Bug Count</title>
<h1>Bugs today</h1>
<div class="grid" id="kinds"></div>
<p id="total"></p>
<button onclick="reset()">Start over</button>
<script>
const kinds = ['🐜 Ant', '🐝 Bee', '🦋 Butterfly', '🕷️ Spider', '🐞 Ladybug', '🪰 Fly'];
let counts = JSON.parse(localStorage.counts || '[0,0,0,0,0,0]');
function show() {
  document.getElementById('kinds').innerHTML = kinds.map((k, i) =>
    '<button onclick="add(' + i + ')">' + k + ' ' + counts[i] + '</button>').join('');
  document.getElementById('total').textContent = 'Total ' + counts.reduce((a, b) => a + b, 0);
  localStorage.counts = JSON.stringify(counts);
}
function add(i) { counts[i]++; beep(); show(); }
function reset() { counts = kinds.map(() => 0); show(); }
show();
</script>` },
  coin: { words: /\b(coins?|heads|tails|dice|die)\b/i, ask: 'a coin flipper that counts', html: `<title>Coin Flip</title>
<h1>Coin flip</h1>
<div class="big" id="result">🪙</div>
<button onclick="flip()">Flip</button>
<p id="count"></p>
<script>
let heads = 0, tails = 0;
function flip() {
  const side = Math.random() < 0.5 ? 'Heads' : 'Tails';
  if (side === 'Heads') heads++; else tails++;
  document.getElementById('result').textContent = side;
  beep(side === 'Heads' ? 800 : 500);
  show();
}
function show() {
  document.getElementById('count').textContent = 'Heads ' + heads + '   Tails ' + tails;
}
show();
</script>` },
  split: { words: /\b(tip|tips|bill|split|discount|percent\w*|sale)\b/i, ask: 'a sale price calculator', html: `<title>Sale Price</title>
<h1>Sale price</h1>
<div class="row">
<label>Price $ <input id="price" type="number" value="40"></label>
<label>Percent off <input id="off" type="number" value="25"></label>
<label>How many <input id="many" type="number" value="2"></label>
</div>
<div class="big" id="result"></div>
<p id="saved"></p>
<script>
function num(id) { return Number(document.getElementById(id).value) || 0; }
function update() {
  const full = num('price') * num('many');
  const saved = full * num('off') / 100;
  document.getElementById('result').textContent = '$' + (full - saved).toFixed(2);
  document.getElementById('saved').textContent = 'You save $' + saved.toFixed(2);
}
for (const id of ['price', 'off', 'many']) document.getElementById(id).oninput = update;
update();
</script>` },
  number: { words: /\b(simple calculator|normal calculator|basic calculator|calculator app|pocket calculator|a calculator|the calculator)\b/i, ask: 'a calculator', html: `<title>Calculator</title>
<div class="big" id="screen">0</div>
<div class="grid" id="keys" style="grid-template-columns:repeat(4,1fr)"></div>
<script>
let text = '';
const keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '-', 'C', '0', '=', '+'];
document.getElementById('keys').innerHTML = keys.map(k => '<button onclick="press(this.textContent)">' + k + '</button>').join('');
function solve(t) {
  const m = t.match(/^(-?[\\d.]+)([÷×+-])([\\d.]+)$/);
  if (!m) return t;
  const a = Number(m[1]), b = Number(m[3]);
  const r = m[2] === '+' ? a + b : m[2] === '-' ? a - b : m[2] === '×' ? a * b : a / b;
  return String(Math.round(r * 1e6) / 1e6);
}
function press(k) {
  if (k === 'C') text = '';
  else if (k === '=') text = solve(text);
  else if ('÷×+-'.includes(k)) text = solve(text) + k;
  else text += k;
  beep();
  document.getElementById('screen').textContent = text || '0';
}
</script>` },
  cards: { words: /\b(flash ?cards?|vocabulary|spanish|french|german|japanese|italian|words in)\b/i, ask: 'flash cards for state capitals', html: `<title>State Capitals</title>
<h1>What is the capital?</h1>
<div class="big" id="word"></div>
<div class="row">
<button onclick="flip()">Flip</button>
<button onclick="next()">Next</button>
</div>
<p id="place"></p>
<script>
const cards = [['Texas', 'Austin'], ['Ohio', 'Columbus'], ['Utah', 'Salt Lake City'], ['Maine', 'Augusta'], ['Oregon', 'Salem']];
let i = 0, back = false;
function show() {
  document.getElementById('word').textContent = cards[i][back ? 1 : 0];
  document.getElementById('place').textContent = (i + 1) + ' of ' + cards.length;
}
function flip() { back = !back; beep(); show(); }
function next() { i = (i + 1) % cards.length; back = false; beep(500); show(); }
show();
</script>` },
  sums: { words: /\b(math|multiplication|multiply|times tables?|addition|adding|subtraction|division|sums)\b/i, ask: 'adding practice', html: `<title>Adding Practice</title>
<h1 id="question"></h1>
<div class="grid" id="answers"></div>
<p id="score"></p>
<script>
let a, b, right = 0, total = 0;
function next() {
  a = 1 + Math.floor(Math.random() * 12);
  b = 1 + Math.floor(Math.random() * 12);
  const answer = a + b;
  const choices = [answer, answer + 1, answer - 1, answer + 2, answer + 10, answer - 2].sort(() => Math.random() - 0.5);
  document.getElementById('question').textContent = a + ' + ' + b + ' = ?';
  document.getElementById('answers').innerHTML = choices.map(c => '<button onclick="pick(' + c + ')">' + c + '</button>').join('');
  document.getElementById('score').textContent = right + ' right of ' + total;
}
function pick(c) {
  total++;
  if (c === a + b) { right++; beep(880); }
  else { beep(200); alert(a + ' + ' + b + ' = ' + (a + b)); }
  next();
}
next();
</script>` },
  rps: { words: /\brock,? ?paper/i, ask: 'rock paper scissors', html: `<title>Rock Paper Scissors</title>
<p class="how">Pick rock, paper or scissors. First to 5 wins.</p>
<div class="big" id="result">Pick one</div>
<div class="row">
<button onclick="play(0)">🪨 Rock</button>
<button onclick="play(1)">📄 Paper</button>
<button onclick="play(2)">✂️ Scissors</button>
</div>
<p id="info"></p>
<script>
const signs = ['🪨', '📄', '✂️'];
let me = 0, them = 0;
function show(text) {
  document.getElementById('result').textContent = text;
  document.getElementById('info').textContent = 'You ' + me + '   Computer ' + them;
}
function startGame() { me = 0; them = 0; show('Pick one'); }
function play(mine) {
  const theirs = Math.floor(Math.random() * 3);
  let text = 'Tie';
  if ((mine + 2) % 3 === theirs) { me++; text = 'You win'; beep(880); }
  else if (mine !== theirs) { them++; text = 'You lose'; beep(200); }
  show(signs[mine] + ' ' + signs[theirs] + ' ' + text);
  if (me === 5 || them === 5) gameOver(me);
}
</script>` },
  match: { words: /\b(memory|matching|match|pairs)\b/i, ask: 'a game where you match pairs of fruit', html: `<title>Fruit Pairs</title>
<p class="how">Turn over two cards. Find every pair.</p>
<p id="info"></p>
<div class="grid" id="board" style="grid-template-columns:repeat(4,1fr)"></div>
<script>
let cards = [], open = [], found = [], turns = 0;
function startGame() {
  cards = ['🍎', '🍌', '🍇', '🍓', '🍍', '🥝'];
  cards = cards.concat(cards).sort(() => Math.random() - 0.5);
  open = []; found = []; turns = 0;
  show();
}
function show() {
  document.getElementById('info').textContent = 'Turns ' + turns;
  document.getElementById('board').innerHTML = cards.map((c, i) =>
    '<button onclick="turn(' + i + ')">' + (open.includes(i) || found.includes(i) ? c : '❔') + '</button>').join('');
}
function turn(i) {
  if (open.length === 2 || open.includes(i) || found.includes(i)) return;
  open.push(i);
  beep(500);
  if (open.length === 2) {
    turns++;
    if (cards[open[0]] === cards[open[1]]) { found.push(...open); open = []; beep(880); }
    else setTimeout(() => { open = []; show(); }, 800);
  }
  show();
  if (found.length === cards.length) gameOver(100 - turns);
}
</script>` },
  tictac: { words: /\b(tic ?tac ?toe|noughts|x'?s and o)/i, ask: 'tic tac toe', html: `<title>Tic Tac Toe</title>
<p class="how">Take turns. Three in a row wins.</p>
<p id="info"></p>
<div class="grid" id="board"></div>
<script>
const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
let cells = [], turn = '❌', done = false;
function startGame() {
  cells = ['', '', '', '', '', '', '', '', ''];
  turn = '❌';
  done = false;
  show(turn + ' goes first');
}
function show(text) {
  document.getElementById('info').textContent = text;
  document.getElementById('board').innerHTML = cells.map((c, i) => '<button onclick="play(' + i + ')">' + (c || '·') + '</button>').join('');
}
function play(i) {
  if (done || cells[i]) return;
  cells[i] = turn;
  beep(600);
  const won = lines.some(l => l.every(j => cells[j] === turn));
  if (won || !cells.includes('')) {
    done = true;
    show(won ? turn + ' wins!' : 'A tie!');
    setTimeout(startGame, 2500);
    return;
  }
  turn = turn === '❌' ? '⭕' : '❌';
  show(turn + ' is next');
}
</script>` },
  guess: { words: /\b(guess\w*)\b/i, ask: 'a game where you guess the secret number', html: `<title>Secret Number</title>
<p class="how">Guess the number from 1 to 100. You have 10 tries.</p>
<h1 id="hint"></h1>
<div class="row">
<input id="guess" type="number" placeholder="Your guess">
<button onclick="check()">Guess</button>
</div>
<p id="info"></p>
<script>
let secret = 0, tries = 0;
function startGame() {
  secret = 1 + Math.floor(Math.random() * 100);
  tries = 10;
  show('Guess from 1 to 100');
}
function show(text) {
  document.getElementById('hint').textContent = text;
  document.getElementById('info').textContent = tries + ' tries left';
}
function check() {
  const box = document.getElementById('guess'), n = Number(box.value);
  if (!box.value) return;
  box.value = '';
  tries--;
  if (n === secret) { beep(880, 0.4); alert('Yes, it was ' + secret + '!'); gameOver(tries + 1); return; }
  beep(300);
  show(n < secret ? n + ' is too low' : n + ' is too high');
  if (tries === 0) { alert('It was ' + secret); gameOver(0); }
}
</script>` },
  simon: { words: /\bsimon\b|\b(remember|repeat) the (colou?rs|pattern|order)/i, ask: 'a game where you repeat the colors', html: `<title>Color Echo</title>
<p class="how">Watch the colors, then tap them in the same order.</p>
<h1 id="info"></h1>
<div class="grid" id="board" style="grid-template-columns:repeat(2,1fr)"></div>
<script>
const colors = ['🟥', '🟦', '🟩', '🟨'], notes = [262, 330, 392, 523];
let order = [], place = 0, lit = -1, ready = false, score = 0;
function show(text) {
  document.getElementById('info').textContent = text;
  document.getElementById('board').innerHTML = colors.map((c, i) => '<button onclick="tap(' + i + ')">' + (i === lit ? '⚪' : c) + '</button>').join('');
}
function startGame() { order = []; score = 0; next(); }
function next() {
  order.push(Math.floor(Math.random() * 4));
  place = 0;
  ready = false;
  order.forEach((c, i) => {
    setTimeout(() => { lit = c; beep(notes[c], 0.3); show('Watch'); }, 700 + i * 700);
    setTimeout(() => { lit = -1; show('Watch'); }, 1100 + i * 700);
  });
  setTimeout(() => { ready = true; show('Your turn'); }, 700 + order.length * 700);
  show('Watch');
}
function tap(i) {
  if (!ready) return;
  beep(notes[i], 0.2);
  if (i !== order[place]) { gameOver(score); return; }
  place++;
  if (place === order.length) { score++; next(); }
}
</script>` },
  hangman: { words: /\bhang ?man\b|\bguess the word\b|\bword game\b/i, ask: 'a hangman game', html: `<title>Hangman</title>
<p class="how">Guess the word, one letter at a time. Six wrong letters and it's over.</p>
<div class="big" id="word"></div>
<p id="info"></p>
<div class="grid" id="letters" style="grid-template-columns:repeat(9,1fr)"></div>
<script>
const words = ['rocket', 'banana', 'dragon', 'castle', 'guitar', 'planet'];
let word = '', used = [], wrong = 0;
function startGame() {
  word = words[Math.floor(Math.random() * words.length)];
  used = [];
  wrong = 0;
  show();
}
function show() {
  document.getElementById('word').textContent = [...word].map(c => used.includes(c) ? c : '_').join(' ');
  document.getElementById('info').textContent = 'Wrong ' + wrong + ' of 6';
  document.getElementById('letters').innerHTML = [...'abcdefghijklmnopqrstuvwxyz'].map(c => '<button onclick="guess(this.textContent)">' + (used.includes(c) ? '·' : c) + '</button>').join('');
}
function guess(c) {
  if (c === '·') return;
  used.push(c);
  if (word.includes(c)) beep(880); else { wrong++; beep(200); }
  show();
  if ([...word].every(x => used.includes(x))) { alert('You got it!'); gameOver(6 - wrong); }
  else if (wrong === 6) { alert('It was ' + word); gameOver(0); }
}
</script>` },
  react: { words: /\b(reaction|reflex\w*|how fast)\b/i, ask: 'a reaction time test', html: `<title>Reaction Time</title>
<p class="how">Wait for green, then tap as fast as you can.</p>
<h1 id="info"></h1>
<button id="light" onclick="tap()" style="font-size:90px;padding:20px 60px"></button>
<script>
let start = 0, wait = null;
function show(light, text) {
  document.getElementById('light').textContent = light;
  document.getElementById('info').textContent = text;
}
function startGame() {
  start = 0;
  show('🔴', 'Wait for green');
  clearTimeout(wait);
  wait = setTimeout(() => { start = Date.now(); show('🟢', 'Tap now!'); beep(880); }, 1500 + Math.random() * 3000);
}
function tap() {
  if (!start) { beep(200); alert('Too soon!'); startGame(); return; }
  const ms = Date.now() - start;
  start = 0;
  gameOver(ms);
}
</script>` },
  snake: { words: /\bsnakes?\b/i, ask: 'a snake game', html: `<title>Snake</title>
<p class="how">Eat the apples. Do not hit a wall or yourself.</p>
<canvas id="c" width="400" height="280"></canvas>
<div class="row">
<button onclick="turn(-1,0)">◀</button>
<button onclick="turn(0,-1)">▲</button>
<button onclick="turn(0,1)">▼</button>
<button onclick="turn(1,0)">▶</button>
</div>
<script>
const c = document.getElementById('c').getContext('2d');
let snake, dx, dy, apple, score, tick = null;
function startGame() {
  snake = [{ x: 5, y: 7 }, { x: 4, y: 7 }];
  dx = 1; dy = 0; score = 0;
  move();
  clearInterval(tick);
  tick = setInterval(step, 260);
}
function move() { apple = { x: Math.floor(Math.random() * 20), y: Math.floor(Math.random() * 14) }; }
function turn(x, y) { if (x !== -dx || y !== -dy) { dx = x; dy = y; } }
function step() {
  const head = { x: snake[0].x + dx, y: snake[0].y + dy };
  if (head.x < 0 || head.y < 0 || head.x > 19 || head.y > 13 || snake.some(s => s.x === head.x && s.y === head.y)) {
    clearInterval(tick);
    gameOver(score);
    return;
  }
  snake.unshift(head);
  if (head.x === apple.x && head.y === apple.y) { score++; beep(880); move(); } else snake.pop();
  c.fillStyle = '#123';
  c.fillRect(0, 0, 400, 280);
  c.fillStyle = 'lime';
  for (const s of snake) c.fillRect(s.x * 20, s.y * 20, 18, 18);
  c.fillStyle = 'red';
  c.fillRect(apple.x * 20, apple.y * 20, 18, 18);
}
</script>` },
  flap: { words: /\b(flappy|flap|fly\w* (?:bird|through))\b/i, ask: 'a flying game', html: `<title>Fly Through</title>
<p class="how">Tap to fly up. Go through the gaps.</p>
<canvas id="c" width="600" height="340"></canvas>
<script>
const c = document.getElementById('c').getContext('2d');
let y, vy, pipe, gap, score, playing = false;
function startGame() {
  y = 150; vy = 0; pipe = 600; gap = 100; score = 0;
  playing = true;
  loop();
}
function loop() {
  if (!playing) return;
  vy += 0.35;
  y += vy;
  pipe -= 4;
  if (pipe < -60) { pipe = 600; gap = 30 + Math.random() * 140; score++; beep(880); }
  c.fillStyle = '#4ab';
  c.fillRect(0, 0, 600, 340);
  c.fillStyle = 'green';
  c.fillRect(pipe, 0, 60, gap);
  c.fillRect(pipe, gap + 150, 60, 340);
  c.fillStyle = 'white';
  c.font = '24px sans-serif';
  c.fillText('Score ' + score, 20, 34);
  c.font = '36px sans-serif';
  c.fillText('🐥', 100, y + 30);
  const hit = pipe < 135 && pipe > 40 && (y < gap || y + 32 > gap + 150);
  if (hit || y > 320 || y < -40) { playing = false; gameOver(score); return; }
  requestAnimationFrame(loop);
}
document.addEventListener('click', () => { if (playing) { vy = -6; beep(500); } });
</script>` },
  fall: { words: /\b(catch\w*|falling|fall|dodge|avoid|basket|asteroids?|meteors?|race|racing|cars? game|rain)\b/i, ask: 'a game where you catch apples', html: `<title>Apple Catch</title>
<p class="how">Tap left or right of the bucket to move it. Catch the apples. Miss 3 and it is over.</p>
<canvas id="c" width="600" height="340"></canvas>
<script>
const c = document.getElementById('c').getContext('2d');
let x, target, apples, score, missed, playing = false;
function startGame() {
  x = 300; target = 300; score = 0; missed = 0;
  apples = [{ x: 200, y: 0 }];
  playing = true;
  loop();
}
function loop() {
  if (!playing) return;
  x += Math.max(-9, Math.min(9, target - x));
  c.fillStyle = '#123';
  c.fillRect(0, 0, 600, 340);
  c.font = '36px sans-serif';
  for (const a of apples) {
    a.y += 2 + score * 0.1;
    c.fillText('🍎', a.x - 20, a.y);
    if (a.y > 310 && Math.abs(a.x - x) < 50) { score++; beep(880); a.y = 0; a.x = 40 + Math.random() * 520; }
    else if (a.y > 345) { missed++; beep(200); a.y = 0; a.x = 40 + Math.random() * 520; }
  }
  c.fillText('🪣', x - 20, 330);
  c.fillStyle = 'white';
  c.font = '24px sans-serif';
  c.fillText('Score ' + score + '   Missed ' + missed, 20, 34);
  if (missed >= 3) { playing = false; gameOver(score); return; }
  requestAnimationFrame(loop);
}
document.getElementById('c').onclick = e => { target = e.offsetX; };
</script>` },
};
const ORDER = ['action', 'sound', 'quiz', 'calc', 'timer', 'list', 'tap', 'random', 'count'];
// the kind of app an idea sounds like. A tie goes to the more particular kind
NAMED.counter = { ...EXAMPLES.count, words: /\b(count(?:er|ing)?|tally)\b(?! ?down)/i };
export function kindOf(idea) {
  for (const k in NAMED) if (NAMED[k].words.test(idea)) return k;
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
- Every button must work, and the code must be complete.
- Keep it friendly for kids.`;

export function messages(idea, { kind = kindOf(idea), shots = 1 } = {}) {
  const ks = [kind, ...ORDER.filter(k => k !== kind)].slice(0, shots).reverse(), ex = k => NAMED[k] || EXAMPLES[k], out = [{ role: 'system', content: SYSTEM }];
  for (const k of ks) out.push({ role: 'user', content: 'Make ' + ex(k).ask }, { role: 'assistant', content: ex(k).html });
  out.push({ role: 'user', content: askOf(idea) });
  return out;
}
export const askOf = idea => { const t = idea.trim().replace(/^(?:(?:can|could) you |please |i (?:want|need|would like) (?:you to )?)*(?:to )?(?:make|build|create|code|write|give)?\s*(?:me |us )?/i, '').replace(/[.!?\s]+$/, ''); return 'Make ' + (/^(an?|the|my|some)\b/i.test(t) ? t : 'an app: ' + t); };
// it can only start with a title and must finish its script, so there's no chat around the page
export const GRAMMAR = `root ::= "<title>" [^<\\n]{2,22} "</title>\\n" any
any ::= [\\t\\n\\x20-\\U0010FFFF]*`;

/* ---------- PAGE: runs inside the sealed frame, never here ----------
   Its source is copied into every app Qwen makes. It puts Qwen's page into the frame's own document, lets the page
   work the way a page does (buttons, boxes, canvas, timers, saving), and after every change sends the window
   what to show. A pinch comes back as a click on the real button. */
export function PAGE(page, o) {
  const D = document, W = window, all = () => [...body.querySelectorAll('*')];
  const saved = ov.data && ov.data.ls ? ov.data : { ls: {}, best: null };
  let body, seq = 0, map = new Map(), last = '', due = 0, kb = null, pickEl = null, mode = 'on', overAt = 0, final = 0, top = 0, cv = null, cx = null, cvKey = '', keysUsed = [], wantsPress = false, says = 0;
  const tell = m => parent.postMessage({ t: 'report', ...m }, '*');

  /* ---------- the parts of a browser this frame doesn't have ---------- */
  let sv = 0;
  const save = () => { if (sv) return; ov.save(saved); sv = setTimeout(() => { sv = 0; ov.save(saved); }, 400); };
  const LSF = { getItem: k => (k in saved.ls ? saved.ls[k] : null), setItem: (k, v) => { saved.ls[k] = String(v); save(); }, removeItem: k => { delete saved.ls[k]; save(); }, clear: () => { saved.ls = {}; save(); }, key: i => Object.keys(saved.ls)[i] ?? null };
  const LS = new Proxy({}, { get: (t, k) => k in LSF ? LSF[k] : k === 'length' ? Object.keys(saved.ls).length : saved.ls[k], set: (t, k, v) => { LSF.setItem(k, v); return true; }, deleteProperty: (t, k) => { LSF.removeItem(k); return true; }, has: (t, k) => k in saved.ls, ownKeys: () => Object.keys(saved.ls), getOwnPropertyDescriptor: (t, k) => k in saved.ls ? { value: saved.ls[k], enumerable: true, configurable: true, writable: true } : undefined });
  const def = (k, v) => { try { Object.defineProperty(W, k, { value: v, configurable: true, writable: true }); } catch {} };
  def('localStorage', LS); def('sessionStorage', LS); def('innerWidth', ov.width); def('innerHeight', ov.height);
  def('alert', t => { says++; ov.toast(String(t)); }); def('confirm', () => true); def('prompt', (t, d) => { throw new Error('prompt() does not exist. Use an <input> instead.'); });
  const beep0 = (f, s, type) => { says++; ov.sound(+f || 700, +s || .12, typeof type === 'string' ? type : 'triangle', .5); }; def('beep', beep0);
  def('say', W.alert); def('scrollTo', () => {});
  let rafs = [], rafId = 0, t0 = 0; def('requestAnimationFrame', f => { rafs.push([++rafId, f]); return rafId; }); def('cancelAnimationFrame', id => { rafs = rafs.filter(r => r[0] !== id); });
  class Param { constructor(v) { this.value = v; } setValueAtTime(v) { this.value = v; return this; } linearRampToValueAtTime() { return this; } exponentialRampToValueAtTime() { return this; } }
  class Node0 { constructor() { this.gain = new Param(1); this.frequency = new Param(440); this.type = 'sine'; } connect(n) { return n; } disconnect() {} start() { this.a = 1; beep0(this.frequency.value, .25, this.type); } stop() {} }
  class AC { constructor() { this.currentTime = 0; this.destination = new Node0(); this.state = 'running'; } createOscillator() { return new Node0(); } createGain() { return new Node0(); } resume() { return Promise.resolve(); } close() { return Promise.resolve(); } }
  def('AudioContext', AC); def('webkitAudioContext', AC); def('Audio', class { play() { beep0(); return Promise.resolve(); } pause() {} });
  // a loop that never ends would freeze the headset too: every while/for calls this (see guard)
  let spins = 0, spinT = 0; def('__spin', () => { if (!spins++) { spinT = performance.now(); Promise.resolve().then(() => { spins = 0; }); } if (spins > 4e6 || (!(spins & 1023) && performance.now() - spinT > 1200)) throw new Error('A loop never ends.'); return true; });

  // "cannot set properties of null" helps nobody: say which id the page asked for and doesn't have
  let gone = ''; const byId = D.getElementById.bind(D); D.getElementById = i => { const e = byId(i); if (!e) gone = i; return e; };
  { const oe = W.onerror; W.onerror = (m, ...a) => oe(gone && /of null/.test(m) ? `There is no element with id="${gone}" on the page.` : m, ...a); }

  /* ---------- who listens to what ---------- */
  const HEAR = new WeakMap(), CLICKY = ['click', 'pointerdown', 'mousedown', 'touchstart', 'pointerup', 'mouseup', 'touchend'], add0 = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (t, ...a) { if (!HEAR.has(this)) HEAR.set(this, new Set()); HEAR.get(this).add(t); return add0.call(this, t, ...a); };
  const hears = (el, ts = CLICKY) => ts.some(t => el['on' + t] || (HEAR.has(el) && HEAR.get(el).has(t)));
  // onclick="…" in the page: made into a plain function, so names like clear() or close() mean the page's own ones
  const FN = W.__fn = {}; let fnN = 0; const fnOf = {};
  const script = code => { const s = D.createElement('script'); s.textContent = code; D.head.append(s); s.remove(); };
  function inline(el) { for (const { name, value } of [...el.attributes]) if (/^on[a-z]+$/.test(name)) { if (!fnOf[value]) { const id = fnOf[value] = 'f' + ++fnN; script(`__fn.${id} = function (event) { ${value}\n};`); } el.removeAttribute(name); el[name] = FN[fnOf[value]] || null; el.dataset.on = value.slice(0, 40); } }

  /* ---------- pinches become clicks ---------- */
  const PT = { pointerdown: 1, pointerup: 1, mousedown: 1, mouseup: 1, mousemove: 1, pointermove: 1, click: 1 };
  function fire(el, type, x = 0, y = 0) {
    const C = type.startsWith('pointer') ? PointerEvent : PT[type] ? MouseEvent : Event, e = new C(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, button: 0 });
    if (type.startsWith('touch')) { const p = [{ clientX: x, clientY: y, pageX: x, pageY: y, identifier: 1, target: el }]; e.touches = type === 'touchend' ? [] : p; e.changedTouches = p; e.targetTouches = e.touches; }
    if (el === cv && PT[type]) { const r = cv.getBoundingClientRect(); Object.defineProperty(e, 'offsetX', { value: x - r.left }); Object.defineProperty(e, 'offsetY', { value: y - r.top }); }
    return el.dispatchEvent(e);
  }
  const anyone = (el, ts) => { for (let n = el; n; n = n.parentNode) if (hears(n, ts)) return true; return hears(W, ts); };
  function down(el, x, y) { if (el === cv) { fire(el, 'pointermove', x, y); fire(el, 'mousemove', x, y); } if (!anyone(el, ['click', 'mousedown', 'pointerdown'])) fire(el, 'touchstart', x, y); fire(el, 'pointerdown', x, y); fire(el, 'mousedown', x, y); }
  function up(el, x, y) { if (!anyone(el, ['click', 'mouseup', 'pointerup'])) fire(el, 'touchend', x, y); fire(el, 'pointerup', x, y); fire(el, 'mouseup', x, y); if (fire(el, 'click', x, y)) { const f = el.tagName === 'BUTTON' && el.type === 'submit' && el.closest('form'); if (f) f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); } }
  const changed = el => { fire(el, 'input'); fire(el, 'change'); };
  function tapped(name) {
    if (name[0] === '!') return special(name.slice(1));
    const m = map.get(name.replace(/[-+]$/, '')); if (!m) return; const el = m, ty = (el.type || '').toLowerCase();
    if (el.tagName === 'SELECT') { pickEl = el; return paint(); }
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      if (ty === 'checkbox') { el.checked = !el.checked; up(el); return changed(el); }
      if (ty === 'radio') { el.checked = true; up(el); return changed(el); }
      if (ty === 'range') { const lo = +(el.min || 0), hi = +(el.max || 100), st = Math.max(+el.step || 1, (hi - lo)/10); el.value = Math.max(lo, Math.min(hi, +el.value + (name.endsWith('-') ? -st : st))); return changed(el); }
      if (ty === 'color') { const P = ['#ff4d4d', '#ff9f43', '#ffe14d', '#2ee9a5', '#4fc3f7', '#7b6cff', '#ff6bd6', '#ffffff', '#222222']; el.value = P[(P.indexOf(el.value) + 1) % P.length]; return changed(el); }
      if (ty !== 'button' && ty !== 'submit' && ty !== 'reset') { if (!el.readOnly) { kb = { el, t: String(el.value || ''), num: ty === 'number' || ty === 'tel', fresh: true }; paint(); } return; }
    }
    const r = el.getBoundingClientRect(), x = r.left + r.width/2, y = r.top + r.height/2; down(el, x, y); up(el, x, y);
  }
  function key(code) { const K = { L: 'ArrowLeft', R: 'ArrowRight', U: 'ArrowUp', D: 'ArrowDown', S: ' ' }[code], n = { L: 37, R: 39, U: 38, D: 40, S: 32 }[code]; const e = t => new KeyboardEvent(t, { key: K, code: K === ' ' ? 'Space' : K, keyCode: n, which: n, bubbles: true, cancelable: true }); body.dispatchEvent(e('keydown')); setTimeout(() => body.dispatchEvent(e('keyup')), 120); }
  function special(n) {
    if (n === 'start') { mode = 'on'; overAt = 0; top = 0; go(); }
    else if (n === 'how') mode = 'how'; else if (n === 'back') mode = 'start';
    else if (n === 'dn') top += 1; else if (n === 'up') top = Math.max(0, top - 1);
    else if (n.startsWith('key:')) return key(n[4]);
    else if (n.startsWith('opt:')) { const s = pickEl; pickEl = null; if (s && n[4] !== 'x') { s.selectedIndex = +n.slice(4); changed(s); } }
    else if (n.startsWith('k:') && kb) { const c = n.slice(2), k = kb;
      if (c === 'ok' || c === 'no') { kb = null; if (c === 'ok') { k.el.value = k.t; changed(k.el); const e = t => new KeyboardEvent(t, { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true, cancelable: true }); for (const t of ['keydown', 'keypress', 'keyup']) k.el.dispatchEvent(e(t)); } }
      else { if (c === 'bs') k.t = k.t.slice(0, -1); else if (k.t.length < 60 || k.fresh) k.t = (k.fresh && k.num ? '' : k.t) + (c === 'sp' ? ' ' : c); k.fresh = false; } }
    paint();
  }

  /* ---------- games: a start screen with the best score, Start and Tutorial, and an end screen ---------- */
  const how = () => { const h = body.querySelector('.how'); return (h && h.textContent.trim()) || o.how || 'Tap the buttons to play.'; };
  const E = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let hasStart = false;
  const scoreNow = () => { try { return W.__score ? W.__score() : undefined; } catch {} };
  function over(s) {
    if (mode !== 'on' || !o.game) return; if (s === undefined || s === null || typeof s === 'object') s = scoreNow(); const n = typeof s === 'boolean' ? NaN : parseFloat(s);
    final = Number.isFinite(n) ? Math.round(n*100)/100 : null; const better = final !== null && (o.low ? final > 0 && (saved.best === null || final < saved.best) : saved.best === null || final > saved.best);
    if (better) { saved.best = final; save(); } o.newBest = better && final !== 0; mode = 'over'; overAt = performance.now(); ov.sound(o.newBest ? 880 : 300, .3); paint();
  }
  function go() { if (typeof W.startGame === 'function') W.startGame(); paint(); }
  W.gameOver = over;
  const best = () => saved.best ? `<p class="best">Best ${E(saved.best)}</p>` : '';
  const screens = {
    start: () => `<div class="cyo"><div class="bigemo">${E(o.icon)}</div><h1>${E(o.name)}</h1>${best()}<div class="row"><button class="go" data-tap="!start">Start</button><button data-tap="!how">Tutorial</button></div></div>`,
    how: () => `<div class="cyo"><h1>How to play</h1><p class="lg">${E(how())}</p><div class="row"><button class="go" data-tap="!start">Start</button><button data-tap="!back">Back</button></div></div>`,
    over: () => `<div class="cyo"><h1>Game over</h1>${final !== null ? `<div class="big">${E(final)}</div>` : ''}${o.newBest ? '<p class="best">New best!</p>' : best()}<div class="row"><button class="go" data-tap="!start">Play again</button></div></div>`,
  };
  function board() {
    const K = (c, t = c, x = '') => `<button class="key ${x}" data-tap="!k:${c}">${t}</button>`, rows = kb.num ? ['123', '456', '789', '-0.'] : ['1234567890', 'qwertyuiop', 'asdfghjkl', "zxcvbnm'"];
    return `<div class="cyo kb"><div class="kbv">${E(kb.t) || '&nbsp;'}</div>${rows.map(r => `<div class="krow">${[...r].map(c => K(c)).join('')}</div>`).join('')}<div class="krow">${K('bs', '⌫', 'wide')}${kb.num ? '' : K('sp', 'space', 'sp')}${K('ok', 'Done', 'wide go')}</div></div>`;
  }
  const options = () => `<div class="cyo"><div class="grid">${[...pickEl.options].slice(0, 15).map((x, i) => `<button class="${i === pickEl.selectedIndex ? 'go' : ''}" data-tap="!opt:${i}">${E(x.textContent)}</button>`).join('')}</div><button data-tap="!opt:x">Back</button></div>`;

  /* ---------- the page, as the window should show it ---------- */
  const id = el => { if (!el.__n) el.__n = 'n' + ++seq; map.set(el.__n, el); return el.__n; };
  const leafy = el => el.children.length === 0 || [...el.children].every(c => /^(B|I|SPAN|STRONG|EM|SMALL|BR)$/.test(c.tagName));
  const dead = new Set();
  function view(node, live, inHot) {                    // a copy of one element, with boxes drawn as things you can pinch
    if (node.nodeType === 3) return node.textContent.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    if (node.nodeType !== 1) return '';
    const el = node, tag = el.localName, ty = (el.type || '').toLowerCase();
    if (/^(script|style|template|title|meta|link|audio|video|iframe|noscript)$/.test(tag) || el.hidden || el.style.display === 'none' || (tag === 'dialog' && !el.open)) return '';
    if (o.game && el.classList.contains('how') && hasStart) return '';
    if (hasStart && tag === 'button' && /^\s*startGame\(\);?\s*$/.test(el.dataset.on || '')) return '';
    const attr = (n, v) => ` ${n}="${E(v)}"`, st = el.getAttribute('style'), cls = [...el.classList].join(' '), base = (el.id ? attr('id', el.id) : '') + (st ? attr('style', st) : '');
    const tap = s => el.disabled ? ' data-off=""' : ` data-tap="${id(el)}${s || ''}"`, C = x => attr('class', (cls + ' ' + x).trim());
    if (tag === 'input' || tag === 'textarea') {
      if (ty === 'hidden' || ty === 'file') return '';
      if (ty === 'checkbox' || ty === 'radio') return `<span${base}${C('chk')}${tap()}>${el.checked ? '✅' : '⬜'}</span>`;
      if (ty === 'range') return `<span${base}${C('rng')}><button${tap('-')}>−</button><progress value="${(+el.value - +(el.min || 0))/((+(el.max || 100) - +(el.min || 0)) || 1)}" max="1"></progress><button${tap('+')}>+</button></span>`;
      if (ty === 'color') return `<span${base}${C('field')}${tap()}><span style="color:${E(el.value)}">⬤</span></span>`;
      if (/button|submit|reset/.test(ty)) return `<button${base}${C('')}${tap()}>${E(el.value)}</button>`;
      const said = (tag === 'input' && el.textContent.trim()) || el.value;          // it often writes the answer into a box's textContent, which a browser wouldn't show
      return `<span${base}${C('field')}${tap()}>${said ? E(said) : `<i>${E(el.placeholder || 'Tap to type')}</i>`}</span>`;
    }
    if (tag === 'select') return `<span${base}${C('field')}${tap()}>${E(el.selectedOptions[0] ? el.selectedOptions[0].textContent : '')} ▾</span>`;
    if (tag === 'canvas') { if (el !== cv) return ''; return `<canvas data-screen></canvas>`; }
    if (tag === 'img') return `<span${base}${C('')}>${E(el.alt || '🖼️')}</span>`;
    if (tag === 'br' || tag === 'hr') return `<${tag}>`;
    const btn = tag === 'button' || tag === 'summary', hot = btn || hears(el), delegated = inHot && !el.closest('button') && leafy(el) && (el.dataset && Object.keys(el.dataset).length || el.classList.length || el.id);
    const kids = [...el.childNodes], inner = () => kids.map(n => view(n, live, inHot || (hears(el) && el !== body))).join('');
    const mine = hot && (btn || leafy(el) || !el.querySelector('button,input,select')) && !(hot && !btn && kids.some(n => n.nodeType === 1 && !leafy(el))) || delegated;
    if (btn && !el.disabled && !anyone(el) && !(el.type === 'submit' && el.closest('form') && anyone(el, ['submit']))) dead.add(el.textContent.trim().slice(0, 24) || 'a button'); 
    const T = /^(div|span|p|b|i|u|s|strong|em|small|mark|sub|sup|h[1-6]|ul|ol|li|button|table|thead|tbody|tfoot|tr|td|th|caption|section|header|footer|main|article|label|progress|meter|details|summary|pre|center|svg|g|path|circle|rect|line|polyline|polygon|ellipse|text)$/.test(tag) ? tag : 'div';
    let extra = ''; if (T === 'progress' || T === 'meter') extra = attr('value', el.value) + attr('max', el.max); if (el.colSpan > 1) extra += attr('colspan', el.colSpan);
    if (el.namespaceURI !== 'http://www.w3.org/1999/xhtml') for (const a of el.attributes) if (!/^(id|class|style|on.*|data-.*)$/.test(a.name)) extra += attr(a.name, a.value);
    if (T === 'details') extra += el.open ? ' open' : '';
    return `<${T}${base}${cls || (btn && el.disabled) || (tag === 'div' && !st) ? C(btn && el.disabled ? 'off' : tag === 'div' && !cls && !st ? 'bx' : '') : ''}${extra}${mine ? tap() : ''}>${inner()}</${T}>`;
  }
  // fit: draw it out of sight at full size, then shrink it to the window. Still too tall at the smallest size: pages
  let ruler = null;
  function fit(html) {
    if (!ruler) { ruler = D.createElement('div'); ruler.className = 'pg'; ruler.id = '__ruler'; ruler.style.cssText = `position:fixed;left:0;top:0;width:${ov.width}px;height:auto;min-height:0;visibility:hidden`; D.documentElement.append(ruler); }
    ruler.innerHTML = html.replace('<canvas data-screen></canvas>', cv ? `<div style="width:${cx.canvas.width}px;height:${cx.canvas.height}px;flex:none"></div>` : '');
    const H = ov.height, pad = 6, h0 = ruler.scrollHeight + pad, w0 = Math.max(ruler.scrollWidth, ov.width);
    let z = Math.min(1, H/h0, ov.width/w0), more = false;
    if (z < 1) for (let i = 0; i < 4; i++) { ruler.style.width = ov.width/z + 'px'; const h = ruler.scrollHeight + pad, w = ruler.scrollWidth; const f = Math.min(1, H/(h*z), ov.width/(w*z)); if (f > .985) break; z *= f; }
    z = Math.floor(z*100)/100; if (z < .55) { z = .62; more = true; ruler.style.width = ov.width/z + 'px'; }
    const full = ruler.scrollHeight*z; ruler.style.width = ov.width + 'px'; tell({ zoom: more ? 0 : z });
    const step = H*.7, maxTop = Math.max(0, Math.ceil((full - H + 70)/step)); if (top > maxTop) top = maxTop; if (!more) top = 0;
    return `<div class="pg" style="width:${ov.width/z}px;height:${more ? 'auto' : H/z + 'px'};transform:scale(${z}) translateY(${more ? -top*step/z : 0}px)">${html}</div>${more ? `<div class="pgs">${top ? '<button data-tap="!up">▲</button>' : ''}${top < maxTop ? '<button data-tap="!dn">▼</button>' : ''}</div>` : ''}`;
  }
  function paint() {
    due = 0; if (!body) return; let h;
    try {
      for (const el of all()) if (el.attributes.length) inline(el);
      if (kb) h = board(); else if (pickEl) h = options(); else if (mode !== 'on') h = screens[mode]();
      else {
        const c = body.querySelector('canvas'); if (c !== cv || (c && cvKey !== c.width + 'x' + c.height)) { cv = c; if (c) { cvKey = c.width + 'x' + c.height; const s = Math.min(1, (ov.width - 28)/c.width, (ov.height - 40)/c.height); cx = ov.screen(Math.round(c.width*s), Math.round(c.height*s)); } }
        const doc = hears(D) || hears(body) || hears(W) || (cv && hears(cv)); if (doc && !wantsPress) { wantsPress = true; press0(); }
        if (cv) { frame0(); wantsPress || press0(); wantsPress = true; }
        map.clear(); dead.clear(); h = [...body.childNodes].map(n => view(n, true, false)).join('');
        if (keysUsed.length) h += `<div class="row pad">${keysUsed.map(c => `<button data-tap="!key:${c}">${{ L: '◀', R: '▶', U: '▲', D: '▼', S: 'Go' }[c]}</button>`).join('')}</div>`;
        h = fit(h);
      }
    } catch (e) { report(e); return; }
    if (h !== last) { last = h; ov.render(h); }
  }
  const report = e => W.onerror(String((e && e.message) || e));
  const soon = () => { if (!due) due = setTimeout(paint, 50); };
  let pOn = false, fOn = false, lastXY = [0, 0];
  function press0() { if (pOn) return; pOn = true;
    ov.on('press', (x, y) => { if (mode !== 'on' || kb || pickEl) return; const el = cv || body, r = el.getBoundingClientRect(); if (x === null) { x = r.width/2; y = r.height/2; } else { x = x*r.width/cx.canvas.width; y = y*r.height/cx.canvas.height; } lastXY = [r.left + x, r.top + y]; down(el, ...lastXY); soon(); });
    ov.on('release', () => { if (mode !== 'on' || kb || pickEl) return; const el = cv || body; up(el, ...lastXY); soon(); }); }
  function frame0() { if (fOn) return; fOn = true;
    ov.on('frame', dt => { t0 += dt*1000; const q = rafs; rafs = []; for (const [, f] of q) f(t0); if (cv && cx) { cx.clearRect(0, 0, cx.canvas.width, cx.canvas.height); cx.drawImage(cv, 0, 0, cx.canvas.width, cx.canvas.height); } }); }
  { const r = W.requestAnimationFrame; def('requestAnimationFrame', f => { frame0(); return r(f); }); }
  ov.on('tap', n => { tapped(n); soon(); });

  /* ---------- begin ---------- */
  D.addEventListener('DOMContentLoaded', () => {
    body = D.body; const css = D.createElement('style'), t = D.createElement('template'); t.innerHTML = page;
    const styles = [...t.content.querySelectorAll('style')].map(s => { s.remove(); return s.textContent; }).join('\n'), scripts = [...t.content.querySelectorAll('script')].map(s => { s.remove(); return s.textContent; });
    css.textContent = o.css.replace(/(^|\})\s*body\b/g, '$1 .pg') + styles.replace(/(^|[\s,}])(html|body)\b(?=[^{}]*\{)/g, '$1.pg') + '\nbody{margin:0}'; D.head.append(css);
    ov.css(o.css.replace(/(^|\})\s*body\b/g, '$1 .pg') + styles.replace(/(^|[\s,}])(html|body)\b(?=[^{}]*\{)/g, '$1.pg'));
    body.className = 'pg'; const ti = t.content.querySelector('title'); if (ti) ti.remove(); body.append(t.content);
    const src = scripts.join('\n'), k = c => new RegExp(c).test(src); if (/key(down|press|up)/.test(src)) keysUsed = [['L', 'ArrowLeft|37\\b'], ['U', 'ArrowUp|38\\b'], ['D', 'ArrowDown|40\\b'], ['R', 'ArrowRight|39\\b'], ['S', "' '|\" \"|Space|32\\b"]].filter(x => k(x[1])).map(x => x[0]);
    hasStart = /\bstartGame\s*(=|\()/.test(src);
    if (o.game) mode = 'start';
    for (const s of scripts) script(o.game ? s.replace(/^startGame\(\);?[ \t]*$/gm, '') : s);
    script('window.__score = () => { try { return score; } catch { return undefined; } };');
    if (W.gameOver !== over) { const own = W.gameOver; W.gameOver = (...a) => { try { own(...a); } finally { over(a[0]); } }; }
    try { D.dispatchEvent(new Event('ready')); } catch {}
    new MutationObserver(soon).observe(body, { childList: true, subtree: true, attributes: true, characterData: true });
    setInterval(() => { if (body.querySelector('input,select,textarea')) soon(); }, 400);
    paint(); setTimeout(() => { if (W.onload) W.onload(); paint(); }, 60);
  });
  // the check that runs before an app reaches Home asks what it saw
  add0.call(W, 'message', e => { if (e.source === parent && e.data && e.data.t === 'ask') { paint(); tell({ dead: mode === 'on' ? [...dead] : [], says, mode, game: !!o.game, hasStart, text: body ? body.innerText.trim().slice(0, 200) : '', canvas: !!cv }); } });
}

// the look every made app starts with (the frame's own copy and the window use the same)
export const CSS = `body{position:absolute;left:0;top:0;transform-origin:0 0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:18px 20px;text-align:center;font:22px/1.3 'Space Grotesk',system-ui,sans-serif;color:#fff}
.pg *,.cyo *{box-sizing:border-box}.pg h1,.pg h2,.pg h3,.pg p,.cyo h1,.cyo p{margin:0}.pg h1,.cyo h1{font-size:30px;line-height:1.2}.pg h2{font-size:26px}
.big{font-size:68px;font-weight:700;line-height:1.1}.bx{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;align-items:center;max-width:100%}
.row{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;align-items:center}.grid{display:grid;grid-template-columns:repeat(3,minmax(96px,1fr));gap:10px;min-width:60%}
.pg button,.cyo button{font:600 22px 'Space Grotesk',system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.17);border:0;border-radius:18px;padding:12px 24px;min-height:62px;min-width:62px}
.cyo .go{background:#1fa978}.pg .off{opacity:.4}.pg ul,.pg ol{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:8px}.pg table{border-spacing:8px}
.field{display:inline-flex;align-items:center;justify-content:center;min-width:120px;min-height:60px;padding:8px 20px;border-radius:16px;background:rgba(0,0,0,.35);box-shadow:inset 0 0 0 2px rgba(255,255,255,.3)}.field i{opacity:.6;font-style:normal}
.pg label{display:inline-flex;align-items:center;gap:10px}.chk{font-size:34px;padding:8px}.rng{display:inline-flex;align-items:center;gap:10px}.rng progress{width:180px;height:18px;accent-color:#2ee9a5}
.cyo{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:20px 30px;text-align:center;font:22px/1.35 'Space Grotesk',system-ui,sans-serif}.cyo .lg{font-size:25px}.best{color:#ffe14d;font-weight:600}.bigemo{font-size:70px;line-height:1}
.kb{gap:7px;padding:12px}.kbv{min-height:52px;font-size:28px;padding:8px 22px;border-radius:14px;background:rgba(0,0,0,.35);min-width:70%}.krow{display:flex;gap:6px;justify-content:center;width:100%}.cyo .key{padding:0;min-width:0;min-height:56px;flex:1;max-width:66px;border-radius:12px}.cyo .key.wide{max-width:130px}.cyo .key.sp{max-width:240px}
.pgs{position:absolute;right:10px;bottom:10px;display:flex;gap:10px}.pgs button{background:#2f6bff;font-size:24px;min-height:62px;min-width:62px;padding:0;border-radius:18px}.pad{margin-top:4px}`;

/* ---------- from what Qwen wrote to an app file ---------- */
const ICONS = [['timer|pomodoro|stopwatch|countdown|clock', '⏱️'], ['egg', '🥚'], ['tea|coffee', '🍵'], ['pizza', '🍕'], ['water|drink|cup', '💧'], ['dice|roll', '🎲'], ['coin|money|tip|bill|budget|price|save', '🪙'], ['shop|grocer|list|to-?do|chore|pack', '📝'], ['planet|space|star|rocket|alien', '🪐'], ['quiz|trivia|question', '🧠'], ['spanish|french|language|word|spell|letter|hangman|alphabet', '🔤'], ['math|multipl|add|calcul|number|convert', '🔢'], ['8 ?ball|fortune|magic', '🎱'], ['rock|paper|scissors', '✊'], ['memory|match', '🃏'], ['mole|whack', '🔨'], ['react|reflex|fast', '⚡'], ['tic|toe', '❌'], ['snake', '🐍'], ['bird|flappy|fly', '🐦'], ['drum|beat|metronome', '🥁'], ['piano|music|song|note', '🎹'], ['breath|calm|relax|yoga|meditat', '🌬️'], ['colou?r|paint|draw|simon', '🎨'], ['workout|push|exercise|gym|squat|run|fitness', '💪'], ['mood|feel|compliment|happy', '😊'], ['dog|cat|pet|feed', '🐾'], ['score|team|sport|goal|ball', '🏆'], ['new year|party|birthday', '🎉'], ['car|drive|race', '🚗'], ['cook|dinner|food|recipe|meal|burger', '🍳'], ['truth|dare|pick|random|wheel|spin', '🎡'], ['light|traffic', '🚦'], ['frog', '🐸'], ['fish', '🐟'], ['dino', '🦖'], ['cat', '🐱'], ['game|play', '🎮']];
const HUES = ['#7b6cff #2f6bff', '#ff9f43 #c0392b', '#2ee9a5 #14706a', '#4fc3f7 #1565c0', '#ff6bd6 #7a1fa2', '#ffd54f #ff6f00', '#ff6b7a #a3123f', '#8bd450 #2e7d32'];
export const iconFor = t => { for (const [w, e] of ICONS) if (new RegExp('\\b(' + w + ')', 'i').test(t)) return e; return '✨'; };
// what Qwen wrote, tidied: only the page, scripts closed, no chat or code fences around it
export function extract(text) {
  let t = String(text || '').replace(/<think>[\s\S]*?<\/think>/g, '').replace(/^[\s\S]*?```(?:html)?\s*\n(?=[\s\S]*<)/, '').replace(/\n```[\s\S]*$/, '').trim(); const at = t.indexOf('<title>'); if (at > 0) t = t.slice(at);
  t = t.replace(/<!doctype[^>]*>|<\/?(?:html|head|body)[^>]*>|<meta[^>]*>|<link[^>]*>/gi, '');
  const open = (t.match(/<script\b/gi) || []).length, shut = (t.match(/<\/script>/gi) || []).length, cut = open > shut; if (cut) t += '\n</script>';
  const end = t.toLowerCase().lastIndexOf('</script>'); if (end > 0) t = t.slice(0, end + 9);
  const name = ((t.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').replace(/\s+/g, ' ').trim().slice(0, 22);
  return { page: t, name, cut };
}
// a list that starts with the example's socks starts empty instead
export const tidy = (page, idea) => /pack|cloth|travel|trip|sock/i.test(idea) ? page : page.replace(/\{\s*"name":\s*"Socks",\s*"done":\s*(?:false|true)\s*\},?/g, '');
// a check on every while and for, so a loop that never ends stops with an error. Skips strings, comments and patterns
export function guard(js) {
  let out = '', i = 0, prev = ''; const n = js.length;
  const skip = () => { const c = js[i], d = js[i + 1];
    if (c === '/' && d === '/') { let j = js.indexOf('\n', i); if (j < 0) j = n; const s = js.slice(i, j); i = j; return s; }
    if (c === '/' && d === '*') { let j = js.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; const s = js.slice(i, j); i = j; return s; }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && js[j] !== c) { if (js[j] === '\\') j++; j++; } const s = js.slice(i, j + 1); i = j + 1; prev = c; return s; }
    if (c === '/' && /[(,=:[!&|?{};\n]|^$/.test(prev)) { let j = i + 1, cl = false; while (j < n && js[j] !== '\n' && (cl || js[j] !== '/')) { if (js[j] === '\\') j++; else if (js[j] === '[') cl = true; else if (js[j] === ']') cl = false; j++; } if (js[j] === '/') { const s = js.slice(i, j + 1); i = j + 1; prev = '/x'; return s; } }
    return null; };
  const group = () => { let depth = 0, s = '', parts = [], st = i + 1; const from = i;                       // from "(" to its ")"
    while (i < n) { const k = i, sk = skip(); if (sk !== null) continue; const c = js[i]; if ('([{'.includes(c)) depth++; else if (')]}'.includes(c)) { depth--; if (!depth) { parts.push(js.slice(st, i)); i++; return { ok: true, parts, text: js.slice(from, i) }; } } else if (c === ';' && depth === 1) { parts.push(js.slice(st, i)); st = i + 1; } if (/\S/.test(c)) prev = c; i++; if (i === k) i++; }
    return { ok: false, text: js.slice(from, n) }; };
  while (i < n) {
    const sk = skip(); if (sk !== null) { out += sk; continue; }
    const m = /[a-zA-Z_$]/.test(js[i]) && !/[\w$.]/.test(js[i - 1] || '') && /^(while|for)\b(\s*)(?=\()/.exec(js.slice(i, i + 40));
    if (m) { i += m[0].length; const g = group(); if (!g.ok) { out += m[0] + g.text; continue; }
      if (m[1] === 'while') out += `while (__spin() && (${guard(g.parts.join(';'))}))`; else if (g.parts.length === 3) out += `for (${g.parts[0]}; ${g.parts[1].trim() ? `__spin() && (${guard(g.parts[1])})` : '__spin()'}; ${g.parts[2]})`; else out += m[0] + g.text;
      prev = ')'; continue; }
    if (/\S/.test(js[i])) prev = js[i]; out += js[i++];
  }
  return out;
}
// the app file: the usual header, then the page just as Qwen wrote it. PAGE is added when it opens (see UAPP), so a fix to PAGE reaches apps made earlier
export function toFile(page, { name, idea = '', icon = iconFor(name + ' ' + idea), hue, size = '640x440' } = {}) {
  let h = 0; for (const c of name) h = (h*31 + c.charCodeAt(0)) >>> 0;
  return `// oVision app\n// name: ${name}\n// icon: ${icon}\n// color: ${hue || HUES[h % HUES.length]}\n// size: ${size}\n// kind: page\n// idea: ${idea.replace(/\s+/g, ' ').slice(0, 200)}\n${page}\n`;
}
export const isPage = code => /^(?:\/\/[^\n]*\n)*\/\/\s*kind:\s*page\b/i.test(code);
export const pageOf = code => code.replace(/^(?:\/\/[^\n]*\n)*/, '').trim();
export const ideaOf = code => ((code.match(/^\/\/\s*idea:\s*(.*)$/m) || [])[1] || '').trim();
export function runnable(a) {
  const page = pageOf(a.code), idea = ideaOf(a.code), low = /reaction|fewest|quickest|fastest/i.test(idea + ' ' + a.name), game = isGame(idea + ' ' + a.name) || /\bfunction startGame\b/.test(page);
  const safe = page.replace(/(<script[^>]*>)([\s\S]*?)(<\/script>)/gi, (m, x, js, y) => x + guard(js) + y), J = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '');
  return `(${PAGE.toString()})(${J(safe)}, ${J({ name: a.name, icon: a.icon, game, low, css: CSS })});\n`;
}

/* ---------- ideas a phone-size Qwen can't do, said before it spends minutes trying ---------- */
const NOPE = [
  [/\b(weather|forecast|news|stocks?|stock market|live scores?|google|wikipedia|youtube|netflix|spotify|tiktok|instagram|internet|website|web ?site|browser|online|multi ?player|maps?|directions|gps|e-?mails?|text messages?|social media|download)\b/i, 'net', 'Apps in oVision are sealed off from the internet, so no AI can make this one really work.'],
  [/\b(camera|photos?|selfie|webcam|microphone|face|record(?:s|ing)? (?:me|my|audio|video|sound)|scan(?:ner|s)?|translat\w+|speech|voice)\b/i, 'sense', 'Apps in oVision can’t use the camera or microphone, so no AI can make this one really work.'],
  [/\b(chat ?bots?|chat ?gpt|assistant|artificial intelligence|ai|a\.i\.|talk to|talks? back)\b/i, 'ai', 'An app can’t have an AI inside it. oSiri is the one to talk to.'],
  [/\b(minecraft|fortnite|roblox|mario|zelda|pok[eé]mon|gta|call of duty|among us|3d|three d|open world|rpg|role ?play\w*|chess|checkers|tower defen[cs]e|platformer|multi ?level|(?:with|has|have|many|different|\d+) levels|story ?mode|operating system|spreadsheets?|(?:photo|video|music) editor|connect (?:four|4)|battleship|poker|blackjack|maze|excel|word processor|simulator|city builder|realistic|solitaire|sudoku|cross ?words?|monopoly|tetris)\b/i, 'big', 'That’s more than Qwen can write on a phone.'],
];
export function tooBig(idea) {
  // a quiz about maps or a speech timer needs none of these
  const plain = /\b(quiz|timer|list|counter|tracker|count ?down|flash ?cards?|score ?board|picker|calculator)\b/i.test(idea);
  for (const [re, kind, why] of NOPE) { const m = idea.match(re); if (m && !(plain && kind !== 'big')) return { kind, why, word: m[0], site: kind === 'big' }; }
  if (idea.length > 220 || (idea.match(/\b(and|also|then|plus|with)\b/gi) || []).length > 5) return { kind: 'long', why: 'That’s a lot for one small app. Qwen does best with one or two things.', site: true };
  return null;
}
export const SITE = 'oddly-inc.com/app';
// small models can get stuck writing the same thing over and over
export const stuck = t => { if (t.length < 700) return false; const a = t.slice(-60); let n = 0, i = t.length; while ((i = t.lastIndexOf(a, i - 1)) >= 0 && ++n < 6) if (i === 0) break; return n >= 5; };
// the whole page is there once its script has closed
export const complete = t => /<script[\s\S]*<\/script>/i.test(t);
export const FIX = why => `It does not work: ${why} Write the whole page again with that fixed.`;
export const CHANGE = what => `Change it: ${what.trim().replace(/[.\s]+$/, '')}. Write the whole page again with that change.`;
// signs that it handed back the example, or shows a broken number, instead of what was asked for
const COUNT = ['water', /\+1 cup|Water today|💧/], TELLS = { counter: COUNT, count: ['water', /\+1 cup|Water today|💧/], timer: ['tea', /Green 2|Black 4|Tea (?:timer|is ready)/i], quiz: ['animal', /tallest\?|a spider have|bird cannot fly/i], list: ['pack|cloth|travel|trip|sock', /\bSocks\b/], calc: ['pizza|slice', /Slices each|🍕/], random: ['dinner|food|eat|lunch|meal', /for dinner|🍣/], sound: ['bell', /🔔/], tap: ['star', /⭐/], action: ['frog', /🐸|🪵/],
  lines: ['friend|conversation|question', /What made you laugh|best trip|Friend Questions|Ask a friend/], clicker: ['pizza', /🍕|pizzas/],
  phases: ['stretch', /Touch your toes|Reach up/], day: ['summer', /summer/i], kinds: ['bug|insect', /Ladybug|🐜|Bugs today/], cards: ['capital|state', /Austin|Texas|the capital/], fall: ['apple', /🍎/] };
export function off(idea, page, shown, kind = kindOf(idea)) {
  if (/\bNaN\b|\bundefined\b|\[object |\bnull\b/.test(shown)) return `It shows "${shown.match(/NaN|undefined|\[object \w+|null/)[0]}" on the screen.`;
  if (/\b(sex\w*|lovers?|naked|nude|porn\w*|kill(?:ing)? (?:yourself|myself)|suicide|cocaine|heroin|fuck\w*|shit\w*|bitch\w*|on a date with you)\b/i.test(page)) return 'Keep every word friendly for kids.';
  const q = page.match(/\ba: \[[^\]]*\]/g) || []; if (q.some(x => { const w = x.match(/'[^']*'|"[^"]*"/g) || []; return new Set(w).size < w.length; })) return 'Two answers to one question are the same. Every answer must be different.';
  const [ok, tell] = TELLS[kind] || []; if (tell && !new RegExp(ok, 'i').test(idea) && tell.test(shown)) return `It still has "${shown.match(tell)[0]}" from the example. Use words for ${askOf(idea).replace(/^Make (?:an app: )?/, '')} instead.`;
  return '';
}
// small slips that can be put right at once, without asking Qwen again (that would take minutes)
export function repair(page, why, kind) {
  const inJs = f => page.replace(/(<script[^>]*>)([\s\S]*)(<\/script>)/i, (m, x, js, y) => x + f(js) + y); let m, out = null;
  // one name for a variable and a function: the function gets a new name
  if ((m = why.match(/Identifier '([\w$]+)' has already been declared/))) { const n = m[1]; if (new RegExp('\\bfunction\\s+' + n + '\\s*\\(').test(page) && new RegExp('\\b(?:let|const|var)\\b[^;\\n]*\\b' + n + '\\b').test(page)) out = page.replace(new RegExp('(^|[^\\w$.])' + n + '\\s*\\(', 'g'), `$1${n}Now(`); }
  // 'You're great': the apostrophe ended the text early
  else if (/SyntaxError/.test(why) && /[A-Za-z]'[a-z]/.test(page)) out = inJs(js => js.replace(/([A-Za-z])'(?=(?:s|t|re|ve|ll|m|d|em)\b)/g, '$1’'));
  // it writes into a place it forgot to put on the page: put it there
  else if ((m = why.match(/no element with id="([\w-]+)"/))) { const n = m[1], uses = [...page.matchAll(new RegExp(`getElementById\\(['"]${n}['"]\\)\\.(\\w+)`, 'g'))].map(x => x[1]);
    if (uses.length && uses.every(u => /^(textContent|innerText|innerHTML|style)$/.test(u))) { const t = `<div${/score|info|status|count|total|laps|msg|message/i.test(n) ? '' : ' class="big"'} id="${n}"></div>`; out = /<\/h1>/i.test(page.split('<script')[0]) ? page.replace(/<\/h1>/i, x => x + '\n' + t) : page.replace(/<script/i, x => t + '\n' + x); } }
  if (out) return out === page ? null : out;
  if (kind === 'nothing' || kind === 'blank') {           // it draws the page in show() and never calls it
    const js = (page.match(/<script[^>]*>([\s\S]*)<\/script>/i) || [])[1] || '', f = ['show', 'draw', 'render', 'init', 'setup', 'createBoard', 'start', 'newGame', 'update'].find(n => new RegExp('^function ' + n + '\\(\\)', 'm').test(js) && !new RegExp('^' + n + '\\(\\)', 'm').test(js));
    return f && !/\bstartGame\b/.test(js) ? page.replace(/<\/script>\s*$/i, `\n${f}();\n</script>`) : null;
  }
  m = why.match(/([A-Za-z_$][\w$]*) is not defined/); if (!m) return null; const v = m[1].replace(/\$/g, '\\$'), js = (page.match(/<script[^>]*>([\s\S]*)<\/script>/i) || [])[1] || '';
  if (!(new RegExp('(^|[^\\w$.])' + v + '\\s*=(?!=|>)').test(js) || new RegExp('clear(?:Interval|Timeout)\\(' + v + '\\)').test(js)) || new RegExp('\\b(?:let|const|var|function|class)\\s+' + v + '\\b').test(js)) return null;
  return page.replace(/<script[^>]*>/i, x => `${x}\nlet ${m[1]};`);
}
