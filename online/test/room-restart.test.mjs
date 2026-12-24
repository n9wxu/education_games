import assert from 'node:assert/strict';
import test from 'node:test';
import { GATOR, hosting, idOf, joining, restartRelay, until, useRelay } from './helpers.mjs';

useRelay();

test('everyone finds the same game again after the relay restarts', async () => {
  const ann = await hosting(GATOR);
  const bob = await joining(GATOR, ann.code, 'Bob', 'b');
  await until(() => bob.state !== null && bob.playerCount === 2);
  ann.state.players[idOf('a')].score = 9;
  await restartRelay();
  await until(() => [ann, bob].filter(room => room.isHost).length === 1
    && [ann, bob].every(room => room.latest?.players.length === 2 && room.latest.players.every(({ away }) => !away)), 30000);
  assert.equal(ann.latest.players.find(({ name }) => name === 'Ann').score, 9);
});
