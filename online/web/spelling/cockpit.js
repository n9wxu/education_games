import { element, escapeHtml, show } from '../common/markup.js';
import { startShell } from '../common/shell.js';
import { HEIGHT, WIDTH, halfWidthOf } from './falling.js';
import { Progress } from './progress.js';
import { prepareSetup, profileFor, showProgress, studyFor } from './setup.js';
import { Bullets, Effects, SHIP_Y, drawPlayerShip, drawSpace, drawWord } from './sky.js';
import { Band } from './band.js';
import { sounds } from './sound.js';

const SHIP_SPEED = 0.2;
const EDGE = 30;
const RELOAD_MS = 100;
const BULLETS_AT_ONCE = 4;
const REPORT_POSITION_MS = 100;
const LEARNED_SHOWN = 10;

const isTyping = event => ['INPUT', 'SELECT'].includes(event.target.tagName);
const byStanding = (a, b) => b.mastered.length - a.mastered.length || b.score - a.score;

// Browsers that fill in a box send key events that have no key.
const isTyped = event => event.key !== undefined;

// The screen and the controls of a spelling game. Each game adds its own news, keys and overlays through
// `variant`: { game, menu, fallSpeed, news(cockpit), onView(cockpit, view), keys(cockpit), onEnter(cockpit) }.
export class Cockpit {
  constructor(variant) {
    this.variant = variant;
    this.progress = new Progress();
    this.bullets = new Bullets();
    this.effects = new Effects();
    this.band = new Band(({ title, by }) => this.effects.caption(`♫ ${title}, by ${by}`, '#8888a0', 580));
    this.room = null;
    this.view = null;
    this.x = WIDTH / 2;
    this.held = new Set();
    this.lastShotAt = 0;
    this.lastFrameAt = 0;
    this.lastReport = { x: null, at: 0 };
    this.ctx = element('canvas').getContext('2d');
    this.news = { ...this.sharedNews(), ...variant.news(this) };
    this.keys = variant.keys(this);
    this.size = { width: WIDTH, height: HEIGHT };
  }

  start() {
    this.listen();
    const menu = { ...this.variant.menu, onShow: () => showProgress(this.progress) };
    startShell({ game: this.variant.game, menu, profile: () => profileFor(this.progress), stage: this.asStage() });
    prepareSetup();
    requestAnimationFrame(now => this.draw(now));
  }

  asStage() {
    return {
      size: this.size,
      enter: room => this.enter(room),
      exit: () => this.exit(),
      view: view => this.receive(view),
      news: item => this.news[item.kind]?.(item),
    };
  }

  enter(room) {
    this.room = room;
    this.view = null;
    this.bullets.clear();
    this.effects.clear();
    show(element('learned'), '');
    element('results').hidden = true;
    this.variant.onEnter?.(this);
    this.band.start();
  }

  exit() {
    this.room = null;
    this.held.clear();
    this.band.stop();
  }

  get me() { return this.view?.ships.find(ship => ship.id === this.room?.me.id); }
  get isPlaying() { return this.me?.playing === true; }
  isMe(id) { return id === this.room?.me.id; }
  act(action) { this.room?.act(action); }

  receive(view) {
    const isFirst = this.view === null;
    const known = new Map(this.view?.words.map(word => [word.id, word]));
    for (const word of view.words) {
      const before = known.get(word.id);
      if (before) word.y = before.y + (word.y - before.y) * 0.3;
    }
    const shipsBefore = new Map(this.view?.ships.map(ship => [ship.id, ship]));
    for (const ship of view.ships) ship.shownX = shipsBefore.get(ship.id)?.shownX ?? ship.x;
    this.view = view;
    if (isFirst && this.me) this.x = this.me.x;
    this.showNumbers();
    if (this.me && !this.me.playing) this.showResults();
    this.variant.onView(this, view);
  }

  sharedNews() {
    return {
      fired: ({ by, x, color }) => { if (!this.isMe(by)) this.bullets.fire(x, color, false); },
      learned: ({ word, outcome }) => {
        if (this.progress.note(word, outcome)) this.act({ act: 'mastered', word, ...studyFor(this.progress) });
      },
      mastered: ({ word }) => {
        this.effects.burst(this.x, 530, '#44dd88');
        this.effects.caption(`Mastered: ${word}`, '#44dd88', 460, this.x);
      },
    };
  }

  // ---- numbers beside the picture

  showNumbers() {
    element('score').textContent = `Team ${this.view.teamScore}`;
    show(element('board'), [...this.view.ships].sort(byStanding).map(ship => this.boardRow(ship)).join(''));
    show(element('learned'), (this.me?.mastered ?? []).slice(-LEARNED_SHOWN).map(word => `<div>★ ${escapeHtml(word)}</div>`).join(''));
  }

  boardRow({ name, color, lives, score, playing }) {
    return `<div class="${playing ? '' : 'is-out'}"><span class="grow" style="color:${escapeHtml(color)}">${escapeHtml(name)}</span>
      <span>${playing ? '♥'.repeat(lives) : 'out'}</span><span>${escapeHtml(score)}</span></div>`;
  }

  showResults() {
    const { score, seen, correct, incorrect, mastered } = this.me;
    const shots = correct + incorrect;
    const accuracy = shots === 0 ? '' : `, ${Math.round(100 * correct / shots)}% right`;
    const words = mastered.length === 0 ? '' : `<p>You mastered: ${mastered.map(escapeHtml).join(', ')}</p>`;
    show(element('results-text'), `<p>You scored ${escapeHtml(score)}. The team scored ${escapeHtml(this.view.teamScore)}.</p>
      <p>${escapeHtml(seen)} words seen${accuracy}</p>${words}`);
    element('results').hidden = false;
  }

  // ---- controls

  listen() {
    document.addEventListener('keydown', event => isTyped(event) && this.keyDown(event));
    document.addEventListener('keyup', event => isTyped(event) && this.held.delete(event.key.toLowerCase()));
    window.addEventListener('blur', () => this.held.clear());
    element('canvas').addEventListener('pointerdown', event => this.aimAt(event));
    this.holdButton('left', 'arrowleft');
    this.holdButton('right', 'arrowright');
    element('fire').addEventListener('pointerdown', () => this.fire());
    element('music').addEventListener('click', () => this.toggleMusic());
    this.showMusicButton();
    element('again').addEventListener('click', () => {
      element('results').hidden = true;
      this.act({ act: 'again' });
    });
  }

  toggleMusic() {
    this.band.toggle();
    this.showMusicButton();
  }

  showMusicButton() {
    element('music').setAttribute('aria-pressed', this.band.isOn);
  }

  holdButton(id, key) {
    const button = element(id);
    button.addEventListener('pointerdown', event => {
      button.setPointerCapture(event.pointerId);
      this.held.add(key);
    });
    for (const ending of ['pointerup', 'pointercancel']) button.addEventListener(ending, () => this.held.delete(key));
  }

  keyDown(event) {
    if (!this.room || isTyping(event) || !this.isPlaying) return;
    const key = event.key.toLowerCase();
    if (key.startsWith('arrow') || key === ' ') event.preventDefault();
    this.held.add(key);
    if (event.repeat) return;
    if (key === ' ' || key === 'arrowup') this.fire();
    this.keys[key]?.();
  }

  aimAt({ clientX, clientY }) {
    if (!this.isPlaying || this.view.isStill) return;
    const box = element('canvas').getBoundingClientRect();
    const x = (clientX - box.left) * WIDTH / box.width;
    const y = (clientY - box.top) * HEIGHT / box.height;
    const target = this.view.words.find(word => Math.abs(x - word.x) < halfWidthOf(word.text) + 16 && Math.abs(y - word.y) < 34);
    this.x = Math.max(EDGE, Math.min(WIDTH - EDGE, target?.x ?? x));
    if (target) this.fire();
  }

  fire() {
    const now = performance.now();
    if (!this.isPlaying || this.view.isStill || now - this.lastShotAt < RELOAD_MS || this.bullets.mine.length >= BULLETS_AT_ONCE) return;
    this.lastShotAt = now;
    this.bullets.fire(this.x, this.me.color, true);
    this.act({ act: 'fire', x: Math.round(this.x) });
    sounds.shoot();
  }

  steer(ms) {
    const direction = (this.held.has('arrowright') || this.held.has('d')) - (this.held.has('arrowleft') || this.held.has('a'));
    this.x = Math.max(EDGE, Math.min(WIDTH - EDGE, this.x + direction * SHIP_SPEED * ms));
  }

  reportPosition(now) {
    const x = Math.round(this.x);
    if (x === this.lastReport.x || now - this.lastReport.at < REPORT_POSITION_MS) return;
    this.lastReport = { x, at: now };
    this.act({ act: 'move', x });
  }

  // ---- drawing

  draw(now) {
    requestAnimationFrame(next => this.draw(next));
    const ms = Math.min(now - this.lastFrameAt, 100);
    this.lastFrameAt = now;
    if (!this.room || !this.view) return;
    this.advance(ms, now);
    const { ctx, effects } = this;
    ctx.save();
    ctx.translate(effects.jolt, effects.jolt);
    drawSpace(ctx);
    for (const word of this.view.words) drawWord(ctx, word, now);
    this.bullets.draw(ctx);
    this.drawShips();
    effects.draw(ctx);
    ctx.restore();
  }

  advance(ms, now) {
    this.effects.advance(ms);
    for (const ship of this.view.ships) ship.shownX += (ship.x - ship.shownX) * Math.min(1, ms / 80);
    if (this.view.isStill) return;
    for (const word of this.view.words) word.y += this.variant.fallSpeed * ms;
    this.bullets.advance(ms, bullet => this.hitWord(bullet));
    if (!this.isPlaying) return;
    this.steer(ms);
    this.reportPosition(now);
  }

  hitWord({ x, y, tail }) {
    const word = this.view.words.find(candidate => Math.abs(x - candidate.x) <= halfWidthOf(candidate.text)
      && tail >= candidate.y - 17 && y <= candidate.y + 17);
    if (!word) return false;
    this.act({ act: 'shoot', word: word.id });
    return true;
  }

  drawShips() {
    for (const ship of this.view.ships) {
      if (ship.playing) drawPlayerShip(this.ctx, { ...ship, x: this.isMe(ship.id) ? this.x : ship.shownX }, this.isMe(ship.id));
    }
  }

  celebrateHere(color) { this.effects.burst(this.x, SHIP_Y - 40, color); }
}
