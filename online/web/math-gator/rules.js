import { OPERATION_OF, anyProblem, newTarget, pick, problemsEqualTo, randomInt } from './sums.js';

export const LANES = 4;
export const APPLE_SPEED = 0.0758;   // pixels per millisecond
export const FLIGHT_MS = 1485;
export const MOUTH_X = 166;
export const STEAL_ZONE = { left: 170, right: 212 };
export const STREAK_TO_STEAL = 3;
export const APPLES_PER_LEVEL = 5;
export const LIVES = 3;
export const THROWERS = {
  monkey: { x: 566, y: 147, points: 1 },
  gorilla: { x: 639, y: 134, points: 2 },
  orangutan: { x: 716, y: 139, points: 5 },
  parrot: { x: 781, y: 147, points: 10 },
};

const APPLE_GAP = 44;
const STREAM_RIGHT = 800;
const REACH = 150;
const BIRD_FIRST_LEVEL = 10;
const BIRD_VISIT_MS = 3000;
const LEVEL_ANIMALS = {
  1: ['monkey'], 2: ['gorilla'], 3: ['monkey', 'gorilla'],
  4: ['orangutan'], 5: ['monkey', 'gorilla', 'orangutan'], 6: ['parrot'],
};

export const animalsAt = level => LEVEL_ANIMALS[level] ?? Object.keys(THROWERS);
const throwIntervalAt = level => (level < 7 ? 5000 : Math.max(200, 1000 / (1 + (level - 7) * 0.15)));

export const newState = () => ({ players: {}, apples: [], nextAppleId: 1 });

const newRun = () => ({
  score: 0, level: 1, lives: LIVES, levelApples: 0, streak: 0, canSteal: false, target: newTarget(1),
  mouthOpen: false, playing: true, recentlyCorrect: [],
  untilThrow: 2000, untilBird: randomInt(20000, 40000), birdLeavesIn: null,
});

function freeLane(state) {
  const taken = new Set(Object.values(state.players).map(player => player.lane));
  return Array.from({ length: LANES }, (_, lane) => lane).find(lane => !taken.has(lane));
}

export function join(state, { id, name }) {
  state.players[id] = { id, name, lane: freeLane(state), away: false, ...newRun() };
}

export function leave(state, id) {
  dropApplesOf(state, id);
  delete state.players[id];
}

export function setAway(state, id, isAway) {
  const player = state.players[id];
  player.away = isAway;
  if (!isAway) return;
  player.mouthOpen = false;
  dropApplesOf(state, id);
}

const dropApplesOf = (state, id) => { state.apples = state.apples.filter(apple => apple.owner !== id); };
const removeApple = (state, apple) => { state.apples = state.apples.filter(other => other !== apple); };

// ---- throwing

const deservesAnEasyOne = ({ recentlyCorrect }) => recentlyCorrect.length === 4 && !recentlyCorrect.includes(true);

function chooseProblem(player, operation) {
  const matching = problemsEqualTo(operation, player.target);
  const shouldMatch = matching.length > 0 && (deservesAnEasyOne(player) || Math.random() < 0.35);
  return shouldMatch ? pick(matching) : anyProblem(operation);
}

function landingSpot(state, player) {
  let x = randomInt(750, STREAM_RIGHT - 10);
  const afloat = state.apples.filter(apple => apple.owner === player.id).sort((a, b) => a.x - b.x);
  for (const apple of afloat) if (Math.abs(x - apple.x) < APPLE_GAP) x = apple.x + APPLE_GAP;
  return Math.min(x, STREAM_RIGHT + 200);
}

function throwApple(state, player, tell) {
  const animal = pick(animalsAt(player.level));
  const { problem, answer, operands } = chooseProblem(player, OPERATION_OF[animal]);
  player.recentlyCorrect = [...player.recentlyCorrect, answer === player.target].slice(-4);
  state.apples.push({
    id: state.nextAppleId++, owner: player.id, lane: player.lane, x: landingSpot(state, player), flightLeft: FLIGHT_MS,
    problem, answer, operands, animal,
  });
  tell(null, 'thrown', { animal });
}

// ---- time passing

export function step(state, ms, tell) {
  for (const player of Object.values(state.players)) if (player.playing && !player.away) stepPlayer(state, player, ms, tell);
  for (const apple of state.apples) {
    if (apple.flightLeft > 0) apple.flightLeft = Math.max(0, apple.flightLeft - ms);
    else apple.x -= APPLE_SPEED * ms;
  }
  state.apples = state.apples.filter(apple => apple.x > -60);
  spaceOutApples(state);
}

function stepPlayer(state, player, ms, tell) {
  player.untilThrow -= ms;
  if (player.untilThrow <= 0) {
    throwApple(state, player, tell);
    player.untilThrow = throwIntervalAt(player.level);
  }
  if (player.birdLeavesIn !== null) stepBird(state, player, ms, tell);
  else if (player.level >= BIRD_FIRST_LEVEL) awaitBird(player, ms, tell);
}

function awaitBird(player, ms, tell) {
  player.untilBird -= ms;
  if (player.untilBird > 0) return;
  player.untilBird = randomInt(15000, 45000);
  player.birdLeavesIn = BIRD_VISIT_MS;
  tell(null, 'bird', { lane: player.lane });
}

function stepBird(state, player, ms, tell) {
  player.birdLeavesIn -= ms;
  if (player.birdLeavesIn > 0) return;
  player.birdLeavesIn = null;
  const [prize] = state.apples
    .filter(apple => apple.owner === player.id && apple.flightLeft === 0 && apple.answer === player.target)
    .sort((a, b) => b.x - a.x);
  if (!prize) return;
  removeApple(state, prize);
  tell(null, 'snatched', { lane: player.lane, x: prize.x });
}

function spaceOutApples(state) {
  for (const id of Object.keys(state.players)) {
    const floating = state.apples.filter(apple => apple.owner === id && apple.flightLeft === 0).sort((a, b) => a.x - b.x);
    for (let i = 1; i < floating.length; i++) floating[i].x = Math.max(floating[i].x, floating[i - 1].x + APPLE_GAP);
  }
}

// ---- what players do

export function act(state, id, action, tell) {
  const player = state.players[id];
  if (action.act === 'again' && !player.playing) return playAgain(state, player);
  if (!player.playing) return;
  if (action.act === 'mouth') player.mouthOpen = action.open === true;
  else if (action.act === 'eat') tryToEat(state, player, action.apple, tell);
  else if (action.act === 'steal' && player.canSteal) steal(state, player, tell);
}

function playAgain(state, player) {
  dropApplesOf(state, player.id);
  Object.assign(player, newRun());
}

function tryToEat(state, player, appleId, tell) {
  const apple = state.apples.find(({ id, owner }) => id === appleId && owner === player.id);
  if (!apple || !player.mouthOpen || apple.flightLeft > 0 || Math.abs(apple.x - MOUTH_X) > REACH) return;
  removeApple(state, apple);
  const isGood = apple.answer === player.target;
  tell(player.id, 'ate', { isGood, operation: OPERATION_OF[apple.animal], operands: apple.operands });
  if (isGood) enjoy(player, apple, tell);
  else suffer(state, player, tell);
}

function enjoy(player, apple, tell) {
  player.score += THROWERS[apple.animal].points;
  player.levelApples++;
  player.streak++;
  const earnedSteal = player.streak >= STREAK_TO_STEAL && !player.canSteal;
  if (earnedSteal) player.canSteal = true;
  if (player.levelApples >= APPLES_PER_LEVEL) changeLevel(player, player.level + 1, 'levelUp', tell);
  else {
    player.target = newTarget(player.level);
    tell(player.id, 'goodEat', { animal: apple.animal, earnedSteal });
  }
}

function changeLevel(player, level, kind, tell) {
  player.level = level;
  player.levelApples = 0;
  player.target = newTarget(level);
  player.untilThrow = Math.min(player.untilThrow, throwIntervalAt(level));
  tell(player.id, kind, { level });
}

function suffer(state, player, tell) {
  player.score = Math.max(0, player.score - 5);
  player.streak = 0;
  player.canSteal = false;
  if (player.levelApples > 0) {
    player.levelApples--;
    tell(player.id, 'badEat');
  } else if (player.level > 1) changeLevel(player, player.level - 1, 'levelDown', tell);
  else loseLife(state, player, tell);
}

function loseLife(state, player, tell) {
  player.lives--;
  if (player.lives > 0) return tell(player.id, 'lostLife', { lives: player.lives });
  player.playing = false;
  player.mouthOpen = false;
  dropApplesOf(state, player.id);
  tell(player.id, 'gameOver', { level: player.level, score: player.score });
}

function steal(state, thief, tell) {
  const isInReach = ({ owner, flightLeft, x }) =>
    owner !== thief.id && flightLeft === 0 && x >= STEAL_ZONE.left && x <= STEAL_ZONE.right;
  const loot = state.apples.filter(isInReach);
  state.apples = state.apples.filter(apple => !loot.includes(apple));
  const change = loot.reduce((total, { answer }) => total + (answer === thief.target ? 10 : -5), 0);
  thief.score = Math.max(0, thief.score + change);
  thief.canSteal = false;
  thief.streak = 0;
  tell(thief.id, 'stole', { change, count: loot.length });
}

// ---- what everyone sees

export function view(state) {
  return {
    players: Object.values(state.players).map(({ id, name, lane, score, level, lives, levelApples, streak, canSteal, target, mouthOpen, playing, away }) =>
      ({ id, name, lane, score, level, lives, levelApples, streak, canSteal, target, mouthOpen, playing, away })),
    apples: state.apples.map(({ id, owner, lane, x, flightLeft, problem, animal }) =>
      ({ id, owner, lane, x: Math.round(x), flightLeft: Math.round(flightLeft), problem, animal })),
  };
}
