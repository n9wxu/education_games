import { recall, remember } from '../common/storage.js';
import { isAwake, music, now, playSamples, sampleRate } from './speaker.js';
import { TRACKS } from './tracks.js';

const IS_ON_KEY = 'spelling-music-on';
const CHUNK_SECONDS = 0.5;
const LOOK_AHEAD_SECONDS = 1.5;
const TOP_UP_MS = 200;

const urlOf = ({ file }) => new URL(`../music/${file}`, import.meta.url).href;

function anotherTrack(current) {
  const others = TRACKS.filter(track => track !== current);
  return others[Math.floor(Math.random() * others.length)];
}

// Plays the tracks in random order, handing each piece to the audio clock a little before it is due.
export class Band {
  constructor(onTrack) {
    this.onTrack = onTrack;
    this.isOn = recall(IS_ON_KEY, true);
    this.isWanted = false;
    this.playing = new Set();
    document.addEventListener('visibilitychange', () => this.playOrRest());
  }

  start() {
    this.isWanted = true;
    this.playOrRest();
  }

  stop() {
    this.isWanted = false;
    this.playOrRest();
  }

  toggle() {
    this.isOn = !this.isOn;
    remember(IS_ON_KEY, this.isOn);
    this.playOrRest();
  }

  get mayPlay() { return this.isWanted && this.isOn && !document.hidden; }

  playOrRest() {
    clearInterval(this.timer);
    if (this.mayPlay) this.timer = setInterval(() => this.topUp(), TOP_UP_MS);
    else this.hush();
  }

  hush() {
    for (const piece of this.playing) piece.stop();
    this.playing.clear();
    this.playedUntil = 0;
  }

  topUp() {
    if (!isAwake() || this.isWaiting) return;
    if (!this.track) this.openTrack();
    else if (this.playedUntil < now() + LOOK_AHEAD_SECONDS) this.ask({ frames: Math.round(sampleRate() * CHUNK_SECONDS) });
  }

  openTrack() {
    this.track = anotherTrack(this.lastTrack);
    this.lastTrack = this.track;
    this.ask({ open: urlOf(this.track), rate: sampleRate() });
  }

  ask(request) {
    this.tracker ??= this.hireTracker();
    this.isWaiting = true;
    this.tracker.postMessage(request);
  }

  hireTracker() {
    const tracker = new Worker(new URL('./tracker.js', import.meta.url));
    tracker.onmessage = ({ data }) => this.hear(data);
    return tracker;
  }

  hear({ opened, failed, ended, left, right }) {
    this.isWaiting = false;
    if (opened) this.onTrack(this.track);
    if (failed || ended) this.track = null;
    if (failed) console.warn('music:', failed);
    if (left && this.mayPlay) this.queue(left, right);
  }

  queue(left, right) {
    const at = Math.max(this.playedUntil ?? 0, now() + 0.05);
    const piece = playSamples(music, at, left, right);
    this.playing.add(piece);
    piece.onended = () => this.playing.delete(piece);
    this.playedUntil = at + left.length / sampleRate();
    this.topUp();
  }
}
