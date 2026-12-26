import { WORDS, lookUp } from './words.js';

// What the two spelling games share: players in ships below, words falling from above.
export const WIDTH = 900;
export const HEIGHT = 600;
export const COLORS = [
  '#44aaff', '#ff4455', '#44dd88', '#ffaa00', '#cc44ff', '#00ccff', '#ff6644', '#ffdd33',
  '#ff77cc', '#00ffaa', '#7744ff', '#ff3300', '#55ffff', '#aaff00', '#ff8800', '#ee44aa',
];
export const SHIP_COUNT = 16;
export const CAPACITY = 8;
export const LIVES = 5;

const EDGE = 30;
const REVIEW_EVERY = 8;
const STUDY_LIMIT = 12;
const EVERYDAY_WORDS = WORDS.slice(0, STUDY_LIMIT).map(({ word }) => word);

export const halfWidthOf = text => (text.length * 11 + 28) / 2;
const pick = list => list[Math.floor(Math.random() * list.length)];
const isActive = player => player.playing && !player.away;
const activePlayers = state => Object.values(state.players).filter(isActive);

export const newRound = () => ({ words: [], teamScore: 0, clock: 0, untilSpawn: 0, handled: 0 });
export const newState = () => ({ players: {}, nextWordId: 1, ...newRound() });

// ---- players

const newRun = () => ({ lives: LIVES, score: 0, playing: true, seen: 0, correct: 0, incorrect: 0, mastered: [] });

export function join(state, { id, name, profile }, extras) {
  const seat = firstFree(state, 'seat', Array.from({ length: CAPACITY }, (_, i) => i));
  const color = firstFree(state, 'color', [...COLORS.filter(c => c === profile.color), ...COLORS]);
  const ship = Number.isInteger(profile.ship) && profile.ship >= 0 && profile.ship < SHIP_COUNT ? profile.ship : 0;
  if (activePlayers(state).length === 0) Object.assign(state, newRound());
  state.players[id] = {
    id, name, seat, color, ship, x: Math.round(62 + seat * (WIDTH - 124) / (CAPACITY - 1)), away: false,
    study: EVERYDAY_WORDS, review: null, ...newRun(), ...extras,
  };
  study(state.players[id], profile);
}

function firstFree(state, property, candidates) {
  const taken = new Set(Object.values(state.players).map(player => player[property]));
  return candidates.find(candidate => !taken.has(candidate));
}

const isKnownWord = word => typeof word === 'string' && lookUp(word) !== undefined;

function study(player, { words, review }) {
  const known = Array.isArray(words) ? words.slice(0, STUDY_LIMIT).filter(isKnownWord) : [];
  if (known.length > 0) player.study = known;
  player.review = isKnownWord(review) ? review : null;
}

export function leave(state, id) {
  state.words = state.words.filter(word => word.owner !== id);
  delete state.players[id];
}

export function setAway(state, id, isAway) { state.players[id].away = isAway; }

export function playAgain(state, player, extras) {
  if (player.playing) return;
  if (activePlayers(state).length === 0) Object.assign(state, newRound());
  Object.assign(player, newRun(), extras);
}

export function move(player, x) {
  if (Number.isFinite(x)) player.x = Math.max(EDGE, Math.min(WIDTH - EDGE, x));
}

// The player's own browser keeps their progress, and reports each word it now counts as mastered.
export function master(player, action, tell) {
  if (!player.study.includes(action.word)) return false;
  player.mastered.push(action.word);
  study(player, action);
  tell(player.id, 'mastered', { word: action.word });
  return true;
}

export function loseLife(state, player, tell) {
  player.lives = Math.max(0, player.lives - 1);
  if (player.lives > 0) return;
  player.playing = false;
  tell(player.id, 'out');
  if (!Object.values(state.players).some(other => other.playing)) tell(null, 'roundOver', { teamScore: state.teamScore });
}

// ---- words

export const removeWord = (state, word) => { state.words = state.words.filter(other => other !== word); };
export const findWord = (state, id) => state.words.find(word => word.id === id);
export const ownerOf = (state, word) => state.players[word.owner];

export function spawnWhenDue(state, ms, { interval, density, misspellChance }) {
  state.untilSpawn -= ms;
  if (state.untilSpawn > 0) return;
  state.untilSpawn = interval;
  const players = activePlayers(state);
  if (players.length === 0 || state.words.length >= players.length * density) return;
  const owner = pick(players);
  const entry = lookUp(nextWordFor(state, owner));
  dropWord(state, owner, entry, entry.misspellings.length > 0 && Math.random() < misspellChance);
  state.handled++;
  owner.seen++;
}

function nextWordFor(state, player) {
  const isReviewTime = player.review !== null && state.handled > 0 && state.handled % REVIEW_EVERY === 0;
  return isReviewTime ? player.review : pick(player.study);
}

export function dropMisspelling(state, owner) {
  const candidates = owner.study.map(lookUp).filter(({ misspellings }) => misspellings.length > 0);
  if (candidates.length > 0) dropWord(state, owner, pick(candidates), true);
}

function dropWord(state, owner, { word, grade, misspellings }, isWrong) {
  const spelling = isWrong ? pick(misspellings) : word;
  const text = grade >= 7 ? withRandomCapitals(spelling) : spelling;
  state.words.push({ id: state.nextWordId++, word, grade, text, isWrong, owner: owner.id, color: owner.color, x: openingFor(state, text), y: -30 });
}

const withRandomCapitals = text => text.replace(/[a-z]/g, letter => (Math.random() < 0.4 ? letter.toUpperCase() : letter));

function openingFor(state, text) {
  const margin = halfWidthOf(text) + 20;
  const anywhere = () => margin + Math.random() * Math.max(0, WIDTH - 2 * margin);
  const nearTheTop = state.words.filter(word => word.y < 80);
  const isClear = x => nearTheTop.every(word => Math.abs(x - word.x) >= margin + halfWidthOf(word.text));
  for (let attempt = 0; attempt < 25; attempt++) {
    const x = anywhere();
    if (isClear(x)) return Math.round(x);
  }
  return Math.round(anywhere());
}

export function fall(state, distance, onLanding) {
  for (const word of [...state.words]) {
    word.y += distance;
    if (word.y <= HEIGHT + 40) continue;
    removeWord(state, word);
    const owner = ownerOf(state, word);
    if (owner && isActive(owner)) onLanding(word, owner);
  }
}

export const learned = (tell, player, word, outcome) => tell(player.id, 'learned', { word: word.word, outcome });

// ---- what everyone sees

const levelOf = player => Math.min(...player.study.map(word => lookUp(word).grade));

export const viewShip = player => ({
  id: player.id, name: player.name, color: player.color, ship: player.ship, x: Math.round(player.x), lives: player.lives,
  score: player.score, playing: player.playing, away: player.away, level: levelOf(player), mastered: player.mastered,
  seen: player.seen, correct: player.correct, incorrect: player.incorrect,
});

export const viewWord = ({ id, text, x, y, color }) => ({ id, text, x, y: Math.round(y), color });
