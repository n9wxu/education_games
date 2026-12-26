import { effects, isAwake, now, tone } from './speaker.js';

function play({ delay = 0, ...sound }) {
  if (isAwake()) tone(effects, now() + 0.02 + delay, sound);
}

const notes = (shape, pitches, { gap, seconds, loudness }) =>
  pitches.forEach((from, i) => play({ shape, from, seconds, loudness, delay: i * gap }));

export const sounds = {
  shoot: () => play({ shape: 'square', from: 1100, to: 280, seconds: 0.07, loudness: 0.12 }),
  rescue: () => notes('sine', [440, 660, 880], { gap: 0.07, seconds: 0.14, loudness: 0.28 }),
  caught: () => notes('square', [330, 440, 550, 660], { gap: 0.055, seconds: 0.12, loudness: 0.16 }),
  spelled: () => notes('sine', [440, 660, 880, 1100], { gap: 0.07, seconds: 0.18, loudness: 0.3 }),
  wrong: () => play({ shape: 'sawtooth', from: 220, to: 70, seconds: 0.32, loudness: 0.3 }),
  oops: () => play({ shape: 'triangle', from: 400, to: 140, seconds: 0.35, loudness: 0.3 }),
  lifeLost: () => notes('sawtooth', [440, 330, 220], { gap: 0.12, seconds: 0.1, loudness: 0.25 }),
  bomb: () => play({ shape: 'sawtooth', from: 80, to: 20, seconds: 0.6, loudness: 0.5 }),
};
