import { spawn } from 'node:child_process';
import { homedir } from 'node:os';
import { after, afterEach, before } from 'node:test';
import { Room } from '../web/common/room.js';
import * as gator from '../web/math-gator/rules.js';
import * as sniper from '../web/spelling-sniper/rules.js';

const RELAY_FOLDER = `${process.env.SITE_FOLDER ?? `${homedir()}/Documents/julicher-games`}/relay`;
// Test files run at the same time, each in its own process with its own relay.
const PORT = 20000 + process.pid % 20000;
export const relayUrl = `ws://127.0.0.1:${PORT}/v1/ws`;

async function startRelay() {
  const relay = spawn(process.execPath, ['server.mjs'], { cwd: RELAY_FOLDER, env: { ...process.env, PORT }, stdio: 'ignore' });
  await until(() => fetch(`http://127.0.0.1:${PORT}/v1/health`).then(reply => reply.ok, () => false));
  return relay;
}

export const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function until(condition, ms = 15000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (await condition()) return;
    await pause(20);
  }
  throw new Error(`gave up waiting for ${condition}`);
}

export const idOf = letter => letter.repeat(32);

export function recorder() {
  const told = [];
  const tell = (to, kind, details = {}) => told.push({ to, kind, ...details });
  return { told, tell, kinds: () => told.map(({ kind }) => kind) };
}

export const GATOR = { app: 'math-gator-test', version: '1', capacity: 4, rules: gator };
export const SNIPER = { app: 'sniper-test', version: '1', capacity: 8, rules: sniper };
const beating = new Set();
let relay;

export async function restartRelay() {
  relay.kill();
  await pause(300);
  relay = await startRelay();
}

export function useRelay() {
  before(async () => { relay = await startRelay(); });
  after(() => relay.kill());
  // The relay lets one address keep only five rooms open.
  afterEach(() => {
    for (const { room, timer } of beating) {
      clearInterval(timer);
      room.leave();
    }
    beating.clear();
  });
}

const playerNamed = (name, letter) => ({ name, id: idOf(letter), profile: {} });
export const optionsFor = (game, name, letter) => ({ game, player: playerNamed(name, letter), relayUrl });

export function keepBeating(room) {
  room.on('view', view => { room.latest = view; });
  const beat = { room, timer: setInterval(() => room.beat(), 100) };
  beating.add(beat);
  room.fallAsleep = () => clearInterval(beat.timer);
  room.wakeUp = () => { beat.timer = setInterval(() => room.beat(), 100); };
  return room;
}

export const hosting = async (game, isPublic = false) => keepBeating(await Room.host(optionsFor(game, 'Ann', 'a'), isPublic));
export const joining = async (game, code, name, letter) => keepBeating(await Room.join(optionsFor(game, name, letter), { code }));
export const namesSeenBy = room => (room.latest?.players ?? room.latest?.ships ?? []).map(({ name }) => name).sort().join();
