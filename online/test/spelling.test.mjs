import assert from 'node:assert/strict';
import test from 'node:test';
import * as invaders from '../web/spelling-invaders/rules.js';
import * as sniper from '../web/spelling-sniper/rules.js';
import { LIVES } from '../web/spelling/falling.js';
import { Progress, STUDY_SIZE } from '../web/spelling/progress.js';
import { WORDS, lookUp } from '../web/spelling/words.js';
import { idOf, recorder } from './helpers.mjs';

const ann = idOf('a');
const bob = idOf('b');

function gameOf(rules, ...ids) {
  const state = rules.newState();
  for (const id of ids) rules.join(state, { id, name: id[0], profile: {} });
  return state;
}

function hang(state, owner, isWrong, x = 850, y = 100) {
  const entry = WORDS.find(({ misspellings }) => misspellings.length > 0);
  const text = isWrong ? entry.misspellings[0] : entry.word;
  const word = { id: state.nextWordId++, word: entry.word, grade: entry.grade, text, isWrong, owner, color: '#fff', x, y };
  state.words.push(word);
  return word;
}

const run = (rules, state, ms, tell) => { for (let t = 0; t < ms; t += 100) rules.step(state, 100, tell); };

test('no misspelling is itself a word in the lists', () => {
  const real = new Set(WORDS.map(({ word }) => word.toLowerCase()));
  for (const { word, misspellings } of WORDS) for (const text of misspellings) assert.ok(!real.has(text.toLowerCase()), `${word}: ${text}`);
});

test('invaders: rescuing scores, shooting a misspelling costs a life', () => {
  const state = gameOf(invaders, ann);
  const { tell } = recorder();
  const good = hang(state, ann, false);
  invaders.act(state, ann, { act: 'shoot', word: good.id }, tell);
  assert.equal(state.players[ann].score, good.grade * 10);
  invaders.act(state, ann, { act: 'shoot', word: hang(state, ann, true).id }, tell);
  assert.equal(state.players[ann].lives, LIVES - 1);
  assert.equal(state.words.length, 0);
});

test('invaders: a stolen word pays half and brings a misspelling, a claimed one is a foul', () => {
  const state = gameOf(invaders, ann, bob);
  const { tell, kinds } = recorder();
  const loose = hang(state, bob, false);
  invaders.act(state, ann, { act: 'shoot', word: loose.id }, tell);
  assert.equal(state.players[ann].score, loose.grade * 5);
  assert.equal(state.words.length, 1);
  const claimed = hang(state, bob, false, state.players[bob].x);
  invaders.step(state, 100, tell);
  invaders.act(state, ann, { act: 'shoot', word: claimed.id }, tell);
  assert.ok(kinds().includes('foul'));
  assert.equal(state.players[ann].score, loose.grade * 5);
});

test('invaders: a missed good word costs its owner a life, a misspelling that lands teaches', () => {
  const state = gameOf(invaders, ann);
  const { tell, told } = recorder();
  hang(state, ann, false, 400, 639);
  hang(state, ann, true, 600, 639);
  invaders.step(state, 100, tell);
  assert.equal(state.players[ann].lives, LIVES - 1);
  assert.deepEqual(told.filter(({ kind }) => kind === 'learned').map(({ outcome }) => outcome), ['missed', 'passed']);
});

test('invaders: a bomb clears only misspellings, and a timeout stops the fall until it runs out', () => {
  const state = gameOf(invaders, ann);
  const { tell, kinds } = recorder();
  const good = hang(state, ann, false);
  hang(state, ann, true);
  invaders.act(state, ann, { act: 'bomb' }, tell);
  invaders.act(state, ann, { act: 'bomb' }, tell);
  assert.deepEqual(state.words, [good]);
  assert.equal(kinds().filter(kind => kind === 'bombed').length, 1);
  invaders.act(state, ann, { act: 'pause' }, tell);
  run(invaders, state, invaders.TIMEOUT_MS - 100, tell);
  assert.equal(good.y, 100);
  run(invaders, state, 200, tell);
  assert.equal(state.timeout, null);
  assert.ok(good.y > 100);
});

test('sniper: hitting a misspelling freezes everyone until it is spelled', () => {
  const state = gameOf(sniper, ann, bob);
  const { tell, kinds } = recorder();
  const word = hang(state, bob, true);
  sniper.act(state, ann, { act: 'shoot', word: word.id }, tell);
  run(sniper, state, 5000, tell);
  assert.equal(word.y, 100);
  sniper.act(state, bob, { act: 'spell', answer: word.word }, tell);
  assert.equal(state.players[bob].score, 0);
  sniper.act(state, ann, { act: 'spell', answer: ` ${word.word.toUpperCase()} ` }, tell);
  assert.equal(state.players[ann].score, word.grade * 15);
  assert.equal(state.spelling, null);
  assert.ok(kinds().includes('spelled'));
});

test('sniper: a wrong answer or no answer lets the word fall on', () => {
  const state = gameOf(sniper, ann);
  const { tell, kinds } = recorder();
  const word = hang(state, ann, true);
  sniper.act(state, ann, { act: 'shoot', word: word.id }, tell);
  sniper.act(state, ann, { act: 'spell', answer: 'nonsense' }, tell);
  assert.ok(state.words.includes(word));
  sniper.act(state, ann, { act: 'shoot', word: word.id }, tell);
  run(sniper, state, sniper.SPELLING_TIME_MS + 200, tell);
  assert.ok(kinds().includes('outOfTime'));
  assert.ok(word.y > 100);
});

test('sniper: the game does not stay frozen for a speller who drops out', () => {
  const state = gameOf(sniper, ann, bob);
  const { tell } = recorder();
  sniper.act(state, ann, { act: 'shoot', word: hang(state, ann, true).id }, tell);
  sniper.setAway(state, ann, true);
  assert.equal(state.spelling, null);
});

test('out of lives ends the round, and playing again starts a new one', () => {
  for (const rules of [invaders, sniper]) {
    const state = gameOf(rules, ann);
    const { tell, kinds } = recorder();
    state.teamScore = 50;
    for (let i = 0; i < LIVES; i++) hang(state, ann, rules === sniper, 100 + i * 150, 639);
    rules.step(state, 100, tell);
    assert.equal(state.players[ann].playing, false);
    assert.ok(kinds().includes('roundOver'));
    rules.act(state, ann, { act: 'again' }, tell);
    assert.equal(state.players[ann].playing, true);
    assert.equal(state.teamScore, 0);
  }
});

test('a hostile profile or action is ignored', () => {
  const state = invaders.newState();
  invaders.join(state, { id: ann, name: 'a', profile: { color: 'url(x)', ship: 99, words: ['<b>', 7], review: {} } });
  const { tell, told } = recorder();
  assert.match(state.players[ann].color, /^#[0-9a-f]{6}$/);
  assert.equal(state.players[ann].ship, 0);
  assert.ok(state.players[ann].study.every(lookUp));
  for (const act of ['constructor', '__proto__', undefined, 'shoot', 'move', 'fire', 'mastered']) invaders.act(state, ann, { act }, tell);
  assert.deepEqual(told, []);
});

test('a word is mastered after ten passes, three spellings and a streak of five', () => {
  const progress = new Progress({});
  const [word] = progress.studyList(1);
  for (let i = 0; i < 10; i++) assert.equal(progress.note(word, 'passed'), false);
  assert.deepEqual([1, 2, 3].map(() => progress.note(word, 'spelled')), [false, false, true]);
  assert.ok(!progress.studyList(1).includes(word));
  assert.equal(progress.studyList(1).length, STUDY_SIZE);
  assert.equal(progress.wordToReview(), word);
  assert.ok(progress.studyList(5).every(studied => lookUp(studied).grade >= 5));
});
