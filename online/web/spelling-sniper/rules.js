import * as falling from '../spelling/falling.js';

export const FALL_SPEED = 0.026;   // pixels per millisecond
export const SPAWNING = { interval: 1100, density: 6, misspellChance: 0.6 };
export const SPELLING_TIME_MS = 20000;

export const newState = () => ({ ...falling.newState(), spelling: null, pausedBy: null });
export const join = (state, player) => falling.join(state, player);

export function setAway(state, id, isAway) {
  falling.setAway(state, id, isAway);
  if (isAway) stopWaitingFor(state, id);
}

export function leave(state, id) {
  stopWaitingFor(state, id);
  falling.leave(state, id);
}

function stopWaitingFor(state, id) {
  if (state.spelling?.by === id) state.spelling = null;
  if (state.pausedBy?.id === id) state.pausedBy = null;
}

export function step(state, ms, tell) {
  if (state.pausedBy) return;
  if (state.spelling) return waitForSpelling(state, ms, tell);
  falling.fall(state, FALL_SPEED * ms, (word, owner) => land(state, word, owner, tell));
  falling.spawnWhenDue(state, ms, SPAWNING);
}

function waitForSpelling(state, ms, tell) {
  state.spelling.left -= ms;
  if (state.spelling.left > 0) return;
  state.spelling = null;
  tell(null, 'outOfTime');
}

function land(state, word, owner, tell) {
  falling.learned(tell, owner, word, word.isWrong ? 'missed' : 'passed');
  if (!word.isWrong) return;
  owner.incorrect++;
  tell(owner.id, 'gotAway', { word: word.word, text: word.text });
  falling.loseLife(state, owner, tell);
}

const ACTIONS = {
  move: (state, player, { x }) => falling.move(player, x),
  fire: (state, player, { x }, tell) => Number.isFinite(x) && tell(null, 'fired', { by: player.id, x, color: player.color }),
  shoot: (state, player, { word: id }, tell) => {
    const word = falling.findWord(state, id);
    if (word) shoot(state, player, word, tell);
  },
  mastered: (state, player, action, tell) => falling.master(player, action, tell),
  spell: (state, player, { answer }, tell) => {
    if (state.spelling?.by === player.id) checkSpelling(state, player, String(answer ?? '').trim().slice(0, 40), tell);
  },
  pause: (state, player) => { state.pausedBy ??= { id: player.id, name: player.name }; },
  resume: state => { state.pausedBy = null; },
};

export function act(state, id, action, tell) {
  const player = state.players[id];
  if (action.act === 'again') return falling.playAgain(state, player);
  if (player.playing && Object.hasOwn(ACTIONS, action.act)) ACTIONS[action.act](state, player, action, tell);
}

function shoot(state, player, word, tell) {
  if (state.spelling || state.pausedBy) return;
  if (word.isWrong) state.spelling = { by: player.id, name: player.name, word: word.id, text: word.text, left: SPELLING_TIME_MS };
  else tell(null, 'badShot', { text: word.text, by: player.id, name: player.name });
}

function checkSpelling(state, player, answer, tell) {
  const word = falling.findWord(state, state.spelling.word);
  state.spelling = null;
  if (!word) return;
  if (answer.toLowerCase() === word.word.toLowerCase()) {
    const points = word.grade * 15;
    falling.removeWord(state, word);
    player.score += points;
    player.correct++;
    state.teamScore += points;
    falling.learned(tell, player, word, 'spelled');
    tell(null, 'spelled', { word: word.word, points, by: player.id, name: player.name });
  } else {
    player.incorrect++;
    falling.learned(tell, player, word, 'missed');
    tell(null, 'misspelled', { word: word.word, answer, by: player.id, name: player.name });
  }
}

export function view(state) {
  return {
    teamScore: state.teamScore,
    isStill: state.spelling !== null || state.pausedBy !== null,
    spelling: state.spelling && { ...state.spelling, left: Math.ceil(state.spelling.left / 1000) },
    pausedBy: state.pausedBy,
    ships: Object.values(state.players).map(falling.viewShip),
    words: state.words.map(word => ({ ...falling.viewWord(word), isFrozen: word.id === state.spelling?.word })),
  };
}
