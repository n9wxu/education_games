import { recall, remember } from '../common/storage.js';

let audio = null;
const channels = [];

class Channel {
  constructor(key, loudnessAtFirst) {
    this.key = key;
    this.volume = recall(key, loudnessAtFirst);
    channels.push(this);
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, value));
    remember(this.key, this.volume);
    if (this.output) this.output.gain.value = this.volume;
  }

  plugIn() {
    this.output = audio.createGain();
    this.output.gain.value = this.volume;
    this.output.connect(audio.destination);
  }
}

export const effects = new Channel('spelling-volume', 0.6);
export const music = new Channel('spelling-music-volume', 0.4);

export const isAwake = () => audio?.state === 'running';
export const now = () => audio.currentTime;
export const sampleRate = () => audio.sampleRate;

// Browsers only let a page make sound after a tap or a key press.
function wake() {
  if (!audio) {
    audio = new AudioContext();
    for (const channel of channels) channel.plugIn();
  }
  if (audio.state === 'suspended') audio.resume();
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, wake, { capture: true, passive: true });

export function tone({ output }, at, { shape, from, to = from, seconds, loudness }) {
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(from, at);
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds);
  envelope.gain.setValueAtTime(loudness, at);
  envelope.gain.exponentialRampToValueAtTime(0.001, at + seconds);
  oscillator.connect(envelope).connect(output);
  oscillator.start(at);
  oscillator.stop(at + seconds);
}

export function playSamples({ output }, at, left, right) {
  const buffer = audio.createBuffer(2, left.length, audio.sampleRate);
  buffer.copyToChannel(left, 0);
  buffer.copyToChannel(right, 1);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.connect(output);
  source.start(at);
  return source;
}
