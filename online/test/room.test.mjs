import assert from 'node:assert/strict';
import test from 'node:test';
import { Room } from '../web/common/room.js';
import { GATOR, SNIPER, hosting, idOf, joining, keepBeating, namesSeenBy, optionsFor, relayUrl, until, useRelay } from './helpers.mjs';

useRelay();

test('playing alone needs no relay', async () => {
  const room = keepBeating(Room.alone(optionsFor(GATOR, 'Solo', 'f')));
  await until(() => namesSeenBy(room) === 'Solo');
});

test('a friend joins by code and both see both', async () => {
  const ann = await hosting(GATOR);
  const bob = await joining(GATOR, ann.code, 'Ann', 'b');
  await until(() => namesSeenBy(ann) === 'Ann,Ann 2' && namesSeenBy(bob) === 'Ann,Ann 2');
  bob.act({ act: 'mouth', open: true });
  await until(() => ann.latest.players.find(({ id }) => id === idOf('b')).mouthOpen);
});

test('only open games are listed, with how many are playing', async () => {
  const game = { ...GATOR, app: 'gator-listing' };
  await hosting(game, true);
  const rooms = await fetch(relayUrl.replace('ws:', 'http:').replace('/ws', '/apps/gator-listing/1/rooms')).then(reply => reply.json());
  assert.deepEqual(rooms.map(({ info }) => info), [{ players: 1, capacity: 4 }]);
});

test('a fifth gator is told the game is full', async () => {
  const ann = await hosting(GATOR);
  for (const letter of ['b', 'c', 'd']) await joining(GATOR, ann.code, letter, letter);
  await until(() => ann.playerCount === 4);
  const eve = await joining(GATOR, ann.code, 'Eve', 'e');
  let why = null;
  eve.on('ended', reason => { why = reason; });
  await until(() => why === 'full');
});

test('the game goes on with its scores when the host leaves', async () => {
  const ann = await hosting(SNIPER);
  const bob = await joining(SNIPER, ann.code, 'Bob', 'b');
  const cat = await joining(SNIPER, ann.code, 'Cat', 'c');
  await until(() => namesSeenBy(cat) === 'Ann,Bob,Cat');
  ann.state.players[idOf('b')].score = 45;
  await until(() => bob.latest.ships.find(({ name }) => name === 'Bob').score === 45);
  ann.leave();
  await until(() => bob.isHost && namesSeenBy(cat) === 'Bob,Cat' && namesSeenBy(bob) === 'Bob,Cat');
  assert.equal(cat.latest.ships.find(({ name }) => name === 'Bob').score, 45);
  await until(() => cat.latest.ships.every(({ away }) => !away));
});

test('a dropped player keeps their score and place', async () => {
  const ann = await hosting(GATOR);
  const bob = await joining(GATOR, ann.code, 'Bob', 'b');
  await until(() => ann.playerCount === 2);
  ann.state.players[idOf('b')].score = 7;
  const lostPeer = bob.relay.you;
  bob.relay.socket.close();
  await until(() => bob.relay.you !== lostPeer && ann.playerOfPeer.get(bob.relay.you) === idOf('b'));
  await until(() => !ann.playerOfPeer.has(lostPeer) && ann.latest?.players.every(({ away }) => !away));
  assert.equal(ann.latest.players.find(({ name }) => name === 'Bob').score, 7);
});
