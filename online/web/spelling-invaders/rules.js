import * as falling from '../spelling/falling.js';

export const FALL_SPEED = 0.028;   // pixels per millisecond
export const SPAWNING = { interval: 1000, density: 7, misspellChance: 0.4 };
export const TIMEOUT_MS = 15000;
const TIMEOUTS = 3;
const FIRST_BOMBS = 1;
const CLAIM_REACH = 80;
const CLAIM_MS = 1200;
const FOUL_PENALTY = 15;

const NEW_RUN = { timeouts: TIMEOUTS, bombs: FIRST_BOMBS };

export const newState = () => ({ ...falling.newState(), timeout: null });
export const join = (state, player) => falling.join(state, player, NEW_RUN);
export const setAway = falling.setAway;

export function leave(state, id) {
  if (state.timeout?.by === id) state.timeout = null;
  falling.leave(state, id);
}

export function step(state, ms, tell) {
  if (state.timeout) return waitOutTimeout(state, ms, tell);
  state.clock += ms;
  claimWords(state);
  falling.fall(state, FALL_SPEED * ms, (word, owner) => land(state, word, owner, tell));
  falling.spawnWhenDue(state, ms, SPAWNING);
}

function waitOutTimeout(state, ms, tell) {
  state.timeout.left -= ms;
  if (state.timeout.left <= 0) resume(state, tell);
}

function claimWords(state) {
  for (const word of state.words) {
    const owner = falling.ownerOf(state, word);
    if (owner && !owner.away && Math.abs(owner.x - word.x) < CLAIM_REACH) word.claimedAt = state.clock;
  }
}

const isClaimed = (state, word) => word.claimedAt !== undefined && state.clock - word.claimedAt < CLAIM_MS;

function land(state, word, owner, tell) {
  falling.learned(tell, owner, word, word.isWrong ? 'passed' : 'missed');
  if (word.isWrong) return;
  tell(null, 'missed', { word: word.word, owner: owner.id });
  falling.loseLife(state, owner, tell);
}

const ACTIONS = {
  move: (state, player, { x }) => falling.move(player, x),
  fire: (state, player, { x }, tell) => Number.isFinite(x) && tell(null, 'fired', { by: player.id, x, color: player.color }),
  shoot: (state, player, { word: id }, tell) => {
    const word = falling.findWord(state, id);
    if (word) shoot(state, player, word, tell);
  },
  bomb: (state, player, _action, tell) => dropBomb(state, player, tell),
  mastered: (state, player, action, tell) => {
    if (falling.master(player, action, tell)) player.bombs++;
  },
  pause: (state, player, _action, tell) => callTimeout(state, player, tell),
};

export function act(state, id, action, tell) {
  const player = state.players[id];
  if (action.act === 'again') return falling.playAgain(state, player, NEW_RUN);
  if (!player.playing) return;
  if (!state.timeout && Object.hasOwn(ACTIONS, action.act)) ACTIONS[action.act](state, player, action, tell);
  else if (action.act === 'resume' && state.timeout?.by === id) resume(state, tell);
}

function shoot(state, player, word, tell) {
  falling.removeWord(state, word);
  if (word.isWrong) {
    player.incorrect++;
    falling.learned(tell, player, word, 'missed');
    tell(null, 'wrongShot', { text: word.text, by: player.id });
    falling.loseLife(state, player, tell);
  } else rescue(state, player, word, tell);
}

function rescue(state, player, word, tell) {
  const isOwn = word.owner === player.id;
  const isFoul = !isOwn && isClaimed(state, word);
  const worth = isOwn ? word.grade * 10 : word.grade * 5;
  const points = isFoul ? 0 : worth;
  if (isFoul) {
    state.teamScore = Math.max(0, state.teamScore - FOUL_PENALTY);
    tell(null, 'foul', { name: player.name });
  }
  player.score += points;
  player.correct++;
  state.teamScore += points;
  tell(null, 'rescued', { word: word.word, points, by: player.id, name: player.name, wasStolen: !isOwn });
  if (isOwn) falling.learned(tell, player, word, 'spelled');
  else falling.dropMisspelling(state, player);
}

function dropBomb(state, player, tell) {
  if (player.bombs <= 0) return;
  player.bombs--;
  const destroyed = state.words.filter(word => word.isWrong);
  state.words = state.words.filter(word => !word.isWrong);
  tell(null, 'bombed', { name: player.name, color: player.color, places: destroyed.map(({ x, y }) => ({ x, y })) });
}

function callTimeout(state, player, tell) {
  if (player.timeouts <= 0) return;
  player.timeouts--;
  state.timeout = { by: player.id, name: player.name, left: TIMEOUT_MS };
  tell(null, 'paused', { name: player.name });
}

function resume(state, tell) {
  state.timeout = null;
  tell(null, 'resumed');
}

export function view(state) {
  return {
    teamScore: state.teamScore,
    isStill: state.timeout !== null,
    timeout: state.timeout && { ...state.timeout, left: Math.ceil(state.timeout.left / 1000) },
    ships: Object.values(state.players).map(player => ({ ...falling.viewShip(player), timeouts: player.timeouts, bombs: player.bombs })),
    words: state.words.map(word => ({ ...falling.viewWord(word), isClaimed: isClaimed(state, word) })),
  };
}
