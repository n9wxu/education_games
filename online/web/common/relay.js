// Client for the Meetpoint relay; the protocol is docs/network-games.md in the julicher-games repository.
export const EVERYONE = 255;
const REPLY_TIMEOUT_MS = 8000;

const relayUrlOfThisPage = () => `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/v1/ws`;

export class Relay {
  constructor({ app, version, url = relayUrlOfThisPage() }) {
    this.url = `${url}?app=${app}&ver=${version}`;
    this.waiting = [];
    this.handlers = {};
    this.forgetRoom();
  }

  forgetRoom() {
    this.you = null;
    this.owner = null;
    this.code = null;
    this.peers = new Set();
  }

  on(type, handler) {
    this.handlers[type] = handler;
    return this;
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.socket = new WebSocket(this.url);
      this.socket.binaryType = 'arraybuffer';
      this.socket.onopen = () => resolve(this);
      this.socket.onerror = () => reject(new Error('unreachable'));
      this.socket.onclose = () => this.dropped();
      this.socket.onmessage = ({ data }) =>
        (typeof data === 'string' ? this.control(JSON.parse(data)) : this.receive(new Uint8Array(data)));
    });
  }

  dropped() {
    for (const { reject } of this.waiting.splice(0)) reject(new Error('unreachable'));
    this.handlers.dropped?.();
  }

  control(message) {
    this.trackRoom(message);
    const index = this.waiting.findIndex(({ reply }) => message.t === reply || message.t === 'error');
    if (index >= 0) {
      const { resolve, reject } = this.waiting.splice(index, 1)[0];
      if (message.t === 'error') reject(Object.assign(new Error(message.code), { details: message }));
      else resolve(message);
      return;
    }
    this.handlers[message.t]?.(message);
  }

  trackRoom(message) {
    if (message.t === 'hosted') {
      Object.assign(this, { you: message.you, owner: message.you, code: message.code, peers: new Set() });
    } else if (message.t === 'welcome') {
      const peers = new Set(message.peers.map(peer => peer.id));
      Object.assign(this, { you: message.you, owner: message.host, code: message.code, peers });
    } else if (message.t === 'join') this.peers.add(message.id);
    else if (message.t === 'leave') this.peers.delete(message.id);
    else if (message.t === 'owner') this.owner = message.id;
    else if (message.t === 'closed') this.forgetRoom();
  }

  receive(frame) {
    if (frame.length < 2) return;
    let message;
    try {
      message = JSON.parse(new TextDecoder().decode(frame.subarray(2)));
    } catch {
      return;
    }
    if (message && typeof message === 'object') this.handlers.message?.(frame[1], message);
  }

  tell(control) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(control));
  }

  request(control, reply) {
    return new Promise((resolve, reject) => {
      const pending = { reply, resolve, reject };
      this.waiting.push(pending);
      this.tell(control);
      setTimeout(() => {
        if (!this.waiting.includes(pending)) return;
        this.waiting.splice(this.waiting.indexOf(pending), 1);
        reject(new Error('unreachable'));
      }, REPLY_TIMEOUT_MS);
    });
  }

  listRooms() { return this.request({ t: 'list' }, 'rooms').then(({ rooms }) => rooms); }
  host(room) { return this.request({ t: 'host', ...room }, 'hosted'); }
  join(room) { return this.request({ t: 'join', ...room }, 'welcome'); }
  describeRoom(info) { this.tell({ t: 'info', info }); }

  send(to, message) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    const body = new TextEncoder().encode(JSON.stringify(message));
    const frame = new Uint8Array(body.length + 2);
    frame[0] = to;
    frame.set(body, 2);
    this.socket.send(frame);
  }

  close() {
    this.handlers = {};
    this.socket?.close();
  }
}
