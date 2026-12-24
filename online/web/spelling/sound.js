import { recall, remember } from '../common/storage.js';

const VOLUME_KEY = 'spelling-volume';
let audio = null;
let output = null;
let volume = recall(VOLUME_KEY, 0.6);

export const currentVolume = () => volume;

export function setVolume(value) {
  volume = Math.max(0, Math.min(1, value));
  remember(VOLUME_KEY, volume);
  if (output) output.gain.value = volume;
}

// Browsers only let a page make sound after a tap or a key press.
function wakeAudio() {
  if (!audio) {
    audio = new AudioContext();
    output = audio.createGain();
    output.gain.value = volume;
    output.connect(audio.destination);
  }
  if (audio.state === 'suspended') audio.resume();
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, wakeAudio, { capture: true, passive: true });

function tone({ shape, from, to = from, seconds, loudness, delay = 0 }) {
  if (!audio) return;
  const start = audio.currentTime + 0.02 + delay;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = shape;
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + seconds);
  envelope.gain.setValueAtTime(loudness, start);
  envelope.gain.exponentialRampToValueAtTime(0.001, start + seconds);
  oscillator.connect(envelope).connect(output);
  oscillator.start(start);
  oscillator.stop(start + seconds);
}

const notes = (shape, pitches, { gap, seconds, loudness }) =>
  pitches.forEach((from, i) => tone({ shape, from, seconds, loudness, delay: i * gap }));

export const sounds = {
  shoot: () => tone({ shape: 'square', from: 1100, to: 280, seconds: 0.07, loudness: 0.12 }),
  rescue: () => notes('sine', [440, 660, 880], { gap: 0.07, seconds: 0.14, loudness: 0.28 }),
  caught: () => notes('square', [330, 440, 550, 660], { gap: 0.055, seconds: 0.12, loudness: 0.16 }),
  spelled: () => notes('sine', [440, 660, 880, 1100], { gap: 0.07, seconds: 0.18, loudness: 0.3 }),
  wrong: () => tone({ shape: 'sawtooth', from: 220, to: 70, seconds: 0.32, loudness: 0.3 }),
  oops: () => tone({ shape: 'triangle', from: 400, to: 140, seconds: 0.35, loudness: 0.3 }),
  lifeLost: () => notes('sawtooth', [440, 330, 220], { gap: 0.12, seconds: 0.1, loudness: 0.25 }),
  bomb: () => tone({ shape: 'sawtooth', from: 80, to: 20, seconds: 0.6, loudness: 0.5 }),
};
