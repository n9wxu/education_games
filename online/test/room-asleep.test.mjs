import test from 'node:test';
import { GATOR, hosting, joining, namesSeenBy, pause, until, useRelay } from './helpers.mjs';

useRelay();

test('a host whose browser falls asleep loses the game to someone awake, and rejoins as a player', async () => {
  const ann = await hosting(GATOR);
  const bob = await joining(GATOR, ann.code, 'Bob', 'b');
  await until(() => namesSeenBy(bob) === 'Ann,Bob');
  await pause(3500);
  ann.fallAsleep();
  await until(() => bob.isHost, 20000);
  ann.wakeUp();
  await until(() => !ann.isHost && namesSeenBy(ann) === 'Ann,Bob');
  await until(() => bob.latest.players.every(({ away }) => !away));
});
