import { element, escapeHtml, show } from '../common/markup.js';
import { startShell } from '../common/shell.js';
import * as rules from './rules.js';
import { HEIGHT, STREAM, Troop, WIDTH, drawLand, newSwingers } from './scenery.js';
import * as river from './river.js';
import { Scores, statsPage } from './scores.js';

const GAME = { app: 'math-gator', version: '1', title: 'Math Gator', capacity: rules.LANES, rules };
const MENU = {
  lead: 'Feed the gator the apples whose answer matches the number on its belly.',
  help: [
    'The animals throw apples with sums on them. Hold <b>Space</b>, or hold a finger on the picture, to open your mouth.',
    'Eat an apple only if its answer is your number. Five right answers take you up a level.',
    'A wrong apple costs 5 points and one of your apples. With no apples left you drop a level, and on level 1 you lose a life.',
    'Three right in a row lets you <b>steal</b>: press <b>S</b> or the Steal button when another player\'s apple is in the gold zone. It is worth 10 if it is your number, and costs 5 if not.',
    'The monkey adds, the gorilla subtracts, the orangutan multiplies and the parrot divides.',
    'Up to four players. Join a game at any time with its code.',
  ],
};
const MOUTH_REACH = 50;
const JUST_LANDED_MS = 600;
const STATS_TURN_MS = 7000;
const BIRD_FLIGHT_MS = 3000;

const canvas = element('canvas');
const ctx = canvas.getContext('2d');
const scores = new Scores();
const troop = new Troop();
const swingers = newSwingers();

let room = null;
let view = null;
let isMouthOpen = false;
let mood = null;
let eaten = [];
let birds = [];
let sparks = [];
let drift = 0;
let lastFrameAt = 0;
let hideFlash = null;
const triedApples = new Set();
const landedAt = new Map();

const me = () => view?.players.find(player => player.id === room?.me.id);

const stage = {
  size: { width: WIDTH, height: HEIGHT + 60 },

  enter(opened) {
    room = opened;
    view = null;
    eaten = [];
    birds = [];
    sparks = [];
    triedApples.clear();
    landedAt.clear();
    element('game-over').hidden = true;
    element('flash').hidden = true;
  },

  exit() {
    room = null;
    isMouthOpen = false;
  },

  view(latest) {
    const known = new Map(view?.apples.map(apple => [apple.id, apple]));
    for (const apple of latest.apples) smooth(apple, known.get(apple.id));
    view = latest;
    element('steal').hidden = !me()?.canSteal;
  },

  news(item) { NEWS[item.kind]?.(item); },
};

function smooth(apple, before) {
  if (!before) return;
  if (apple.flightLeft === 0 && before.flightLeft > 0 && !landedAt.has(apple.id)) landedAt.set(apple.id, performance.now());
  if (apple.flightLeft === 0 && Math.abs(apple.x - before.x) < 40) apple.x = before.x + (apple.x - before.x) * 0.3;
}

// ---- what happened

const NEWS = {
  thrown: ({ animal }) => troop.throwFrom(animal, performance.now()),
  bird: ({ lane }) => birds.push({ lane, seenAt: performance.now() }),
  snatched: ({ lane, x }) => {
    scatter(['✗', '✗'], x, STREAM.top + (river.rowOf(lane, me()?.lane ?? 3) + 0.5) * STREAM.laneHeight, '#FF3333');
    if (lane === me()?.lane) flash('BIRD STOLE\nYOUR APPLE!', '#FF5555', 1800);
  },
  ate: ({ isGood, operation, operands }) => scores.note(operation, operands, isGood ? 'right' : 'wrong'),
  goodEat: ({ animal, earnedSteal }) => {
    eaten.push(animal);
    celebrate();
    if (earnedSteal) flash('STEAL READY!', '#FFD700', 2000);
  },
  levelUp: ({ level }) => {
    eaten = [];
    celebrate();
    flash(`LEVEL UP!\nLevel ${level}`, '#FFD700', 2800);
  },
  badEat: () => {
    eaten.pop();
    grimace();
  },
  levelDown: ({ level }) => {
    eaten = [];
    grimace();
    flash(`LEVEL DOWN\nLevel ${level}`, '#FF8844', 2500);
  },
  lostLife: ({ lives }) => {
    grimace();
    flash(`OUCH!\n${lives} ${lives === 1 ? 'life' : 'lives'} left`, '#FF5555', 2200);
  },
  stole: ({ change, count }) => {
    if (count === 0) flash('NOTHING THERE!', '#FF8844', 1500);
    else flash(`STOLEN! ${change >= 0 ? '+' : ''}${change}`, change >= 0 ? '#FFD700' : '#FF8844', 2000);
  },
  gameOver: endRun,
};

function endRun({ level, score }) {
  isMouthOpen = false;
  scores.finishRun({ name: me()?.name ?? room.me.name, level, score });
  element('final-score').textContent = `Level ${level}, ${score} points`;
  show(element('best-runs'), scores.runs.map(run => `<li>${escapeHtml(run.name)}: ${run.score}</li>`).join(''));
  element('game-over').hidden = false;
}

function setMood(name, ms) { mood = { name, until: performance.now() + ms }; }

function celebrate() {
  setMood('goodEat', 700);
  scatter(['★', '★', '✦', '✦'], rules.MOUTH_X, river.MOUTH_Y, '#FFD700');
}

function grimace() {
  setMood('badEat', 500);
  scatter(['−5', '✗', '✗'], rules.MOUTH_X, river.MOUTH_Y, '#FF3333');
}

function flash(text, color, ms) {
  const box = element('flash');
  box.textContent = text;
  box.style.color = color;
  box.hidden = false;
  clearTimeout(hideFlash);
  hideFlash = setTimeout(() => { box.hidden = true; }, ms);
}

function scatter(symbols, x, y, color) {
  if (document.hidden) return;
  for (const symbol of symbols) {
    sparks.push({ symbol, color, x, y, vx: (Math.random() - 0.5) * 0.3, vy: -0.18 - Math.random() * 0.18, life: 800 });
  }
}

// ---- playing

function setMouth(open) {
  if (!room || !me()?.playing || open === isMouthOpen) return;
  isMouthOpen = open;
  room.act({ act: 'mouth', open });
}

function eatWhatFloatsIn(now) {
  if (!isMouthOpen) return;
  const isInMouth = ({ id, owner, flightLeft, x }) => owner === room.me.id && flightLeft === 0 && !triedApples.has(id)
    && now - (landedAt.get(id) ?? 0) > JUST_LANDED_MS && Math.abs(x - rules.MOUTH_X) < MOUTH_REACH;
  for (const { id } of view.apples.filter(isInMouth)) {
    triedApples.add(id);
    room.act({ act: 'eat', apple: id });
  }
}

const steal = () => room?.act({ act: 'steal' });
const isTyping = event => event.target.tagName === 'INPUT';

document.addEventListener('keydown', event => {
  if (!room || isTyping(event)) return;
  if (event.code === 'Space' && element('game-over').hidden) {
    event.preventDefault();
    setMouth(true);
  } else if (event.code === 'KeyS') steal();
});
document.addEventListener('keyup', event => {
  if (event.code !== 'Space' || !room) return;
  if (element('game-over').hidden) event.preventDefault();
  setMouth(false);
});
canvas.addEventListener('pointerdown', event => {
  canvas.setPointerCapture(event.pointerId);
  setMouth(true);
});
for (const ending of ['pointerup', 'pointercancel']) canvas.addEventListener(ending, () => setMouth(false));
window.addEventListener('blur', () => setMouth(false));
element('steal').addEventListener('click', steal);
element('again').addEventListener('click', () => {
  eaten = [];
  element('game-over').hidden = true;
  room.act({ act: 'again' });
});

// ---- drawing

function draw(now) {
  requestAnimationFrame(draw);
  const ms = Math.min(now - lastFrameAt, 100);
  lastFrameAt = now;
  if (!room) return;
  drift += ms * 0.09;
  drawLand(ctx, drift);
  for (const swinger of swingers) swinger.draw(ctx, ms);
  const player = me();
  if (!player) return;
  river.moveApples(view.apples, ms);
  eatWhatFloatsIn(now);
  drawPlay(player, now, ms);
}

function drawPlay(player, now, ms) {
  troop.draw(ctx, view.players.map(({ level }) => level), now);
  if (player.canSteal) river.drawStealZone(ctx, now);
  for (const apple of view.apples) river.drawApple(ctx, apple, player.lane, now);
  for (const other of view.players) if (other !== player) river.drawOtherGator(ctx, other, player.lane);
  river.drawMyGator(ctx, player, now < (mood?.until ?? 0) ? mood.name : isMouthOpen ? 'open' : 'idle');
  birds = birds.filter(({ seenAt }) => now - seenAt < BIRD_FLIGHT_MS);
  for (const bird of birds) river.drawBird(ctx, bird, player.lane, now);
  drawSparks(ms);
  river.drawScoreboard(ctx, view.players, scores.runs);
  river.drawHud(ctx, player, eaten);
}

function drawSparks(ms) {
  sparks = sparks.filter(spark => (spark.life -= ms) > 0);
  ctx.font = 'bold 20px Arial';
  ctx.textAlign = 'center';
  for (const spark of sparks) {
    spark.x += spark.vx * ms;
    spark.y += spark.vy * ms;
    spark.vy += 0.0005 * ms;
    ctx.globalAlpha = spark.life / 800;
    ctx.fillStyle = spark.color;
    ctx.fillText(spark.symbol, spark.x, spark.y);
  }
  ctx.globalAlpha = 1;
}

let statsTurn = 0;
function turnStatsPage() { show(element('stats'), statsPage(scores, statsTurn++)); }

turnStatsPage();
setInterval(turnStatsPage, STATS_TURN_MS);
startShell({ game: GAME, menu: MENU, profile: () => ({}), stage });
requestAnimationFrame(draw);
