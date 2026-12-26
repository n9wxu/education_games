import { element, escapeHtml, show } from '../common/markup.js';
import { recall, remember } from '../common/storage.js';
import { COLORS, SHIP_COUNT } from './falling.js';
import { drawShip } from './ships.js';
import { effects, music } from './speaker.js';
import { TRACKS } from './tracks.js';
import { LEVELS } from './words.js';

const CHOICES_KEY = 'spelling-choices';
const choices = recall(CHOICES_KEY, { color: COLORS[0], ship: 0, level: 1 });

const LEVEL_FIELD = `<label class="field">Start with words from <select id="level">
  ${LEVELS.map(level => `<option value="${level}">level ${level}</option>`).join('')}</select></label>`;
const COLOR_FIELD = `<div class="swatches" role="group" aria-label="Ship color">
  ${COLORS.map((color, i) => `<button class="swatch" data-color="${color}" style="background:${color}" aria-label="Color ${i + 1}"></button>`).join('')}</div>`;
const SHIP_FIELD = `<div class="swatches" role="group" aria-label="Ship">
  ${Array.from({ length: SHIP_COUNT }, (_, i) => `<button class="swatch" data-ship="${i}" aria-label="Ship ${i + 1}"><canvas width="44" height="44"></canvas></button>`).join('')}</div>`;
const VOLUME_FIELDS = `<label class="field">Sound <input id="volume" type="range" min="0" max="100"></label>
  <label class="field">Music <input id="music-volume" type="range" min="0" max="100"></label>
  <details><summary>Who made the music</summary><ul>${TRACKS.map(({ title, by }) => `<li>${title}, by ${by}</li>`).join('')}</ul>
  <p>Played with <a href="https://lib.openmpt.org/" rel="noopener" target="_blank">libopenmpt</a>.</p></details>`;

// The level, colour and ship a player picks in the menu, remembered on their device.
export function prepareSetup() {
  const fields = element('setup');
  fields.innerHTML = LEVEL_FIELD + COLOR_FIELD + SHIP_FIELD + VOLUME_FIELDS;
  element('level').value = choices.level;
  element('level').addEventListener('change', ({ target }) => choose({ level: Number(target.value) }));
  connectSlider('volume', effects);
  connectSlider('music-volume', music);
  fields.addEventListener('click', ({ target }) => {
    const { color, ship } = target.closest('.swatch')?.dataset ?? {};
    if (color) choose({ color });
    if (ship) choose({ ship: Number(ship) });
  });
  showChoices();
}

function connectSlider(id, channel) {
  element(id).value = channel.volume * 100;
  element(id).addEventListener('input', ({ target }) => channel.setVolume(target.value / 100));
}

function choose(change) {
  Object.assign(choices, change);
  remember(CHOICES_KEY, choices);
  showChoices();
}

function showChoices() {
  for (const swatch of element('setup').querySelectorAll('.swatch')) {
    const { color, ship } = swatch.dataset;
    const isChosen = color === choices.color || (ship !== undefined && Number(ship) === choices.ship);
    swatch.setAttribute('aria-pressed', isChosen);
    if (ship !== undefined) drawSample(swatch.firstElementChild, Number(ship), isChosen);
  }
}

function drawSample(canvas, ship, isChosen) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 44, 44);
  drawShip(ctx, { x: 22, y: 25, ship, color: isChosen ? choices.color : '#8888a0', scale: 0.8 });
}

export const studyFor = progress => ({ words: progress.studyList(choices.level), review: progress.wordToReview() });
export const profileFor = progress => ({ color: choices.color, ship: choices.ship, ...studyFor(progress) });

export function showProgress(progress) {
  const begun = progress.summary().filter(({ mastered }) => mastered > 0);
  show(element('progress'), begun.length === 0
    ? '<p>Words you master are listed here, on this device.</p>'
    : begun.map(({ grade, mastered, total }) => `<p>Level ${grade}: ${mastered} of ${total} words</p>`).join('')
      + `<p class="chips">${progress.masteredWords.sort().map(word => `<span>${escapeHtml(word)}</span>`).join('')}</p>`);
}
