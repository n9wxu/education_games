import { EVERYONE, Relay } from './relay.js';

const HOST_SILENCE_LIMIT_MS = 4000;
const RECONNECT_DELAY_MS = 1500;
const AWAY_LIMIT_MS = 45000;
const LONGEST_STEP_MS = 250;
const BEATS_PER_SNAPSHOT = 10;
// Places for players whose old connection has not been given up yet.
const SPARE_CONNECTIONS = 4;

const randomSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const cleanName = name => String(name ?? '').trim().slice(0, 12) || 'Player';
const isPlayerId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

// A game that people drop in to and out of. The host's browser runs the rules and sends everyone what to
// draw; its regular snapshots let any other player carry the game on. See docs/design.md.
export class Room {
  constructor({ game, player, relayUrl }) {
    this.game = game;
    this.me = { ...player, name: cleanName(player.name) };
    this.relayUrl = relayUrl;
    this.relay = null;
    this.isHost = true;
    this.isPublic = false;
    this.code = null;
    this.ledgerEntry = null;
    this.state = null;
    this.awayMs = {};
    this.playerOfPeer = new Map();
    this.unsentNews = [];
    this.beats = 0;
    this.lastBeatAt = performance.now();
    this.left = false;
    this.listeners = {};
    this.tell = (to, kind, details = {}) => this.unsentNews.push({ to, kind, ...details });
  }

  on(type, listener) {
    this.listeners[type] = listener;
    return this;
  }

  emit(type, ...details) { this.listeners[type]?.(...details); }

  static alone(options) {
    const room = new Room(options);
    room.begin();
    return room;
  }

  static async host(options, isPublic) {
    const room = new Room(options);
    room.isPublic = isPublic;
    room.ledgerEntry = { id: randomSecret(), key: randomSecret() };
    await room.closeIfFails(async () => {
      await room.connect();
      await room.open();
    });
    room.begin();
    return room;
  }

  static async join(options, where) {
    const room = new Room(options);
    await room.closeIfFails(async () => {
      await room.connect();
      await room.enter(where);
    });
    return room;
  }

  async closeIfFails(opening) {
    try {
      await opening();
    } catch (error) {
      this.left = true;
      this.relay.close();
      throw error;
    }
  }

  begin() {
    this.state = this.game.rules.newState();
    this.admit(this.me);
  }

  async connect() {
    this.relay = new Relay({ app: this.game.app, version: this.game.version, url: this.relayUrl })
      .on('message', (from, message) => this.receive(from, message))
      .on('leave', ({ id }) => this.peerLeft(id))
      .on('owner', () => this.hostChanged())
      .on('closed', ({ why }) => this.closed(why))
      .on('dropped', () => this.reconnect());
    await this.relay.connect();
  }

  async open() {
    await this.relay.host({
      name: `${this.me.name}'s game`, max: this.game.capacity + SPARE_CONNECTIONS, public: this.isPublic,
      info: this.roomInfo(), game: this.ledgerEntry, quiet: HOST_SILENCE_LIMIT_MS,
    });
    this.isHost = true;
    this.code = this.relay.code;
  }

  async enter(where) {
    await this.relay.join({ ...where, name: this.me.name });
    this.isHost = false;
    this.code = this.relay.code;
    this.greetHost();
  }

  greetHost() { this.relay.send(this.relay.owner, { kind: 'hello', player: this.me }); }

  get playerCount() { return this.state ? Object.keys(this.state.players).length : 0; }

  roomInfo() { return { players: this.playerCount, capacity: this.game.capacity }; }

  // ---- playing

  act(action) {
    if (this.isHost) this.perform(this.me.id, action);
    else this.relay.send(this.relay.owner, { kind: 'act', action });
  }

  perform(playerId, action) {
    if (!this.state?.players[playerId] || !isObject(action)) return;
    this.game.rules.act(this.state, playerId, action, this.tell);
    this.shareNews();
  }

  beat() {
    const now = performance.now();
    const elapsed = Math.min(now - this.lastBeatAt, LONGEST_STEP_MS);
    this.lastBeatAt = now;
    this.beats++;
    if (this.isHost && this.state) this.hostBeat(elapsed);
    else if (this.beats % BEATS_PER_SNAPSHOT === 0) this.relay?.send(this.relay.owner, { kind: 'awake' });
  }

  hostBeat(elapsed) {
    this.dropLongAbsent(elapsed);
    this.game.rules.step(this.state, elapsed, this.tell);
    this.shareNews();
    const view = this.game.rules.view(this.state);
    this.relay?.send(EVERYONE, { kind: 'view', view });
    this.emit('view', view);
    if (this.beats % BEATS_PER_SNAPSHOT === 0) this.shareSnapshot(EVERYONE);
  }

  shareNews() {
    const news = this.unsentNews.splice(0);
    if (news.length === 0) return;
    this.relay?.send(EVERYONE, { kind: 'news', news });
    this.hear(news);
  }

  hear(news) {
    for (const item of news) if (item.to === null || item.to === this.me.id) this.emit('news', item);
  }

  shareSnapshot(to) {
    const { state, awayMs, ledgerEntry, isPublic } = this;
    this.relay?.send(to, { kind: 'snapshot', state, awayMs, ledgerEntry, isPublic });
  }

  // ---- who is here, host only

  admit({ id, name, profile }) {
    if (this.state.players[id]) this.setAway(id, false);
    else if (this.playerCount < this.game.capacity) {
      this.game.rules.join(this.state, { id, name: this.unusedName(cleanName(name)), profile: isObject(profile) ? profile : {} }, this.tell);
      this.relay?.describeRoom(this.roomInfo());
    } else return false;
    this.shareNews();
    return true;
  }

  unusedName(name) {
    const taken = new Set(Object.values(this.state.players).map(player => player.name));
    let candidate = name;
    for (let number = 2; taken.has(candidate); number++) candidate = `${name.slice(0, 10)} ${number}`;
    return candidate;
  }

  setAway(id, isAway) {
    if (isAway) this.awayMs[id] = 0;
    else delete this.awayMs[id];
    this.game.rules.setAway(this.state, id, isAway, this.tell);
  }

  dropLongAbsent(elapsed) {
    for (const id of Object.keys(this.awayMs)) {
      this.awayMs[id] += elapsed;
      if (this.awayMs[id] > AWAY_LIMIT_MS) this.dismiss(id);
    }
  }

  dismiss(id) {
    delete this.awayMs[id];
    if (!this.state.players[id]) return;
    this.game.rules.leave(this.state, id, this.tell);
    this.relay?.describeRoom(this.roomInfo());
  }

  peerLeft(peer) {
    const id = this.playerOfPeer.get(peer);
    this.playerOfPeer.delete(peer);
    const isStillHere = [...this.playerOfPeer.values()].includes(id);
    if (this.isHost && this.state?.players[id] && !isStillHere) this.setAway(id, true);
  }

  hostChanged() {
    const wasHost = this.isHost;
    this.isHost = this.relay.owner === this.relay.you;
    if (this.isHost && !wasHost) this.takeOver();
    else if (!this.isHost) this.greetHost();
  }

  // Everyone else is away until their hello arrives.
  takeOver() {
    this.playerOfPeer.clear();
    this.unsentNews = [];
    if (!this.state) this.state = this.game.rules.newState();
    for (const id of Object.keys(this.state.players)) if (id !== this.me.id && !(id in this.awayMs)) this.setAway(id, true);
    this.admit(this.me);
    this.relay.describeRoom(this.roomInfo());
    this.shareSnapshot(EVERYONE);
  }

  // ---- messages

  receive(from, message) {
    const handler = this.isHost ? HOST_HANDLERS[message.kind] : from === this.relay.owner && GUEST_HANDLERS[message.kind];
    if (handler) handler(this, message, from);
  }

  // ---- losing and finding the relay

  closed(why) {
    if (why === 'replaced') return this.reconnect();
    this.end(why);
  }

  end(why) {
    this.left = true;
    this.relay?.close();
    this.emit('ended', why);
  }

  async reconnect() {
    if (this.left || this.reconnecting) return;
    this.reconnecting = true;
    this.emit('connection', false);
    while (!this.left && !(await this.returnToRoom())) await pause(RECONNECT_DELAY_MS);
    this.reconnecting = false;
    if (this.left) this.relay?.close();
    else this.emit('connection', true);
  }

  async returnToRoom() {
    try {
      this.relay.close();
      await this.connect();
      await this.enter({ code: this.code });
      return true;
    } catch (error) {
      return ['away', 'no-room'].includes(error.message) && this.ledgerEntry !== null && this.reopen();
    }
  }

  async reopen() {
    try {
      await this.open();
    } catch (error) {
      if (error.message === 'game-live') this.code = error.details.join;
      return false;
    }
    this.takeOver();
    return true;
  }

  leave() {
    this.left = true;
    if (this.relay && this.isHost && this.state) {
      this.dismiss(this.me.id);
      this.shareSnapshot(EVERYONE);
    } else this.relay?.send(this.relay.owner, { kind: 'bye' });
    this.relay?.close();
  }
}

const HOST_HANDLERS = {
  hello: (room, { player }, from) => {
    if (!isObject(player) || !isPlayerId(player.id) || !room.state) return;
    if (!room.admit(player)) return room.relay.send(from, { kind: 'full' });
    room.playerOfPeer.set(from, player.id);
    room.shareSnapshot(from);
  },
  act: (room, { action }, from) => room.perform(room.playerOfPeer.get(from), action),
  bye: (room, _message, from) => {
    const id = room.playerOfPeer.get(from);
    room.playerOfPeer.delete(from);
    if (id) room.dismiss(id);
  },
};

const GUEST_HANDLERS = {
  view: (room, { view }) => room.emit('view', view),
  news: (room, { news }) => room.hear(news),
  snapshot: (room, { state, awayMs, ledgerEntry, isPublic }) => Object.assign(room, { state, awayMs, ledgerEntry, isPublic }),
  full: room => room.end('full'),
};
