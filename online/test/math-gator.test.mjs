import assert from 'node:assert/strict';
import test from 'node:test';
import * as rules from '../web/math-gator/rules.js';
import { anyProblem, problemsEqualTo } from '../web/math-gator/sums.js';
import { idOf, recorder } from './helpers.mjs';

const ann = idOf('a');
const bob = idOf('b');

function gameWith(...ids) {
  const state = rules.newState();
  for (const id of ids) rules.join(state, { id, name: id[0] });
  return state;
}

function float(state, owner, answer, x = rules.MOUTH_X) {
  const apple = { id: state.nextAppleId++, owner, lane: state.players[owner].lane, x, flightLeft: 0, problem: '?', answer, operands: [1, 2], animal: 'monkey' };
  state.apples.push(apple);
  return apple.id;
}

function eat(state, id, answer, tell) {
  rules.act(state, id, { act: 'mouth', open: true }, tell);
  rules.act(state, id, { act: 'eat', apple: float(state, id, answer) }, tell);
}

const eatRight = (state, id, tell) => eat(state, id, state.players[id].target, tell);
const eatWrong = (state, id, tell) => eat(state, id, state.players[id].target + 1, tell);

const valueOf = problem => {
  const [, a, sign, b] = problem.match(/^(\d+)([+\-×÷])(\d+)$/);
  return { '+': a => b => a + b, '-': a => b => a - b, '×': a => b => a * b, '÷': a => b => a / b }[sign](Number(a))(Number(b));
};

test('every sum has the answer it claims', () => {
  for (const operation of ['addition', 'subtraction', 'multiplication', 'division']) {
    for (let i = 0; i < 300; i++) {
      const { problem, answer } = anyProblem(operation);
      assert.equal(valueOf(problem), answer, problem);
    }
    for (let target = 0; target <= 12; target++) {
      for (const { problem, answer } of problemsEqualTo(operation, target)) {
        assert.equal(answer, target);
        assert.equal(valueOf(problem), target, problem);
      }
    }
  }
});

test('five right apples raise the level', () => {
  const state = gameWith(ann);
  const { tell, kinds } = recorder();
  for (let i = 0; i < rules.APPLES_PER_LEVEL; i++) eatRight(state, ann, tell);
  assert.equal(state.players[ann].level, 2);
  assert.equal(state.players[ann].score, 5);
  assert.ok(kinds().includes('levelUp'));
});

test('wrong apples on level 1 end the run after three lives, and it can start again', () => {
  const state = gameWith(ann);
  const { tell, kinds } = recorder();
  for (let i = 0; i < rules.LIVES; i++) eatWrong(state, ann, tell);
  assert.equal(state.players[ann].playing, false);
  assert.equal(kinds().at(-1), 'gameOver');
  rules.act(state, ann, { act: 'again' }, tell);
  assert.equal(state.players[ann].playing, true);
  assert.equal(state.players[ann].lives, rules.LIVES);
});

test('a closed mouth eats nothing, and nobody eats from another lane', () => {
  const state = gameWith(ann, bob);
  const { tell } = recorder();
  rules.act(state, ann, { act: 'eat', apple: float(state, ann, 1) }, tell);
  rules.act(state, ann, { act: 'mouth', open: true }, tell);
  rules.act(state, ann, { act: 'eat', apple: float(state, bob, 1) }, tell);
  assert.equal(state.apples.length, 2);
});

test('three in a row earn one steal from the gold zone', () => {
  const state = gameWith(ann, bob);
  const { tell } = recorder();
  for (let i = 0; i < rules.STREAK_TO_STEAL; i++) eatRight(state, ann, tell);
  assert.equal(state.players[ann].canSteal, true);
  const before = state.players[ann].score;
  float(state, bob, state.players[ann].target, 190);
  float(state, bob, state.players[ann].target, 400);
  rules.act(state, ann, { act: 'steal' }, tell);
  assert.equal(state.players[ann].score, before + 10);
  assert.equal(state.players[ann].canSteal, false);
  assert.equal(state.apples.length, 1);
});

test('players get different lanes, and a freed lane is used again', () => {
  const state = gameWith(ann, bob, idOf('c'), idOf('d'));
  assert.deepEqual(Object.values(state.players).map(({ lane }) => lane), [0, 1, 2, 3]);
  rules.leave(state, bob);
  rules.join(state, { id: idOf('e'), name: 'e' });
  assert.equal(state.players[idOf('e')].lane, 1);
});

test('apples are thrown, cross the stream in about ten seconds, and leave', () => {
  const state = gameWith(ann);
  const { tell, kinds } = recorder();
  for (let ms = 0; ms < 60000; ms += 100) rules.step(state, 100, tell);
  assert.equal(kinds().filter(kind => kind === 'thrown').length, 12);
  assert.ok(state.apples.length <= 3);
});

test('nothing is thrown to someone who is away', () => {
  const state = gameWith(ann);
  const { tell, kinds } = recorder();
  rules.setAway(state, ann, true);
  for (let ms = 0; ms < 20000; ms += 100) rules.step(state, 100, tell);
  assert.deepEqual(kinds(), []);
});
