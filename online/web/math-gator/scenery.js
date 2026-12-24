import { ANIMALS, BACKGROUND, HERO, HEROINE, drawFrame, drawPart } from './pictures.js';
import { THROWERS, animalsAt } from './rules.js';

export const WIDTH = 950;
export const HEIGHT = 500;
export const STREAM = { top: 285, bottom: 485, laneHeight: 50 };
export const SCOREBOARD_X = 808;
const GROUND_Y = 270;
const ANIMAL_HEIGHT = 95;
const SIGNS = { monkey: '+', gorilla: '−', orangutan: '×', parrot: '÷' };

// ---- the bank and the stream

export function drawLand(ctx, drift) {
  drawJungle(ctx, drift);
  drawBank(ctx, GROUND_Y, STREAM.top, ['#4a8020', '#2a5010']);
  drawGrass(ctx, STREAM.top, 38, -10, '#5aaa28');
  drawStream(ctx, drift);
  drawBank(ctx, STREAM.bottom, HEIGHT, ['#2a5010', '#5a3a1a']);
  drawGrass(ctx, STREAM.bottom, 70, 13, '#4aaa28');
  ctx.fillStyle = 'rgba(0,0,0,0.72)';
  ctx.fillRect(SCOREBOARD_X, 0, WIDTH - SCOREBOARD_X, HEIGHT);
}

function drawJungle(ctx, drift) {
  const slack = 50;
  const width = WIDTH + slack;
  const position = Math.abs((drift * 0.1) % (2 * slack) - slack);
  ctx.fillStyle = '#2a5a1a';
  ctx.fillRect(0, 0, WIDTH, GROUND_Y);
  drawPart(ctx, BACKGROUND, { x: 0, width: BACKGROUND.width, height: BACKGROUND.height }, { x: position - slack, y: 0, width, height: GROUND_Y });
}

function drawBank(ctx, top, bottom, [light, dark]) {
  const gradient = ctx.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, light);
  gradient.addColorStop(1, dark);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, top, WIDTH, bottom - top);
}

function drawGrass(ctx, y, spacing, height, color) {
  ctx.fillStyle = color;
  for (let x = 0; x < WIDTH; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (const [dx, dy] of [[-4, 1], [3, 0.5], [8, 1.2], [14, 0.4], [18, 0]]) ctx.lineTo(x + dx, y + dy * height);
    ctx.fill();
  }
}

function drawStream(ctx, drift) {
  const water = ctx.createLinearGradient(0, STREAM.top, 0, STREAM.bottom);
  water.addColorStop(0, '#7BC8E8');
  water.addColorStop(0.2, '#3a8ab8');
  water.addColorStop(1, '#1a4a6a');
  ctx.fillStyle = water;
  ctx.fillRect(0, STREAM.top, WIDTH, STREAM.bottom - STREAM.top);
  drawLaneLines(ctx);
  drawRipples(ctx, drift);
}

function drawLaneLines(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  for (let y = STREAM.top + STREAM.laneHeight; y < STREAM.bottom; y += STREAM.laneHeight) {
    ctx.beginPath();
    ctx.moveTo(60, y);
    ctx.lineTo(SCOREBOARD_X, y);
    ctx.stroke();
  }
}

function drawRipples(ctx, drift) {
  ctx.strokeStyle = 'rgba(255,255,255,0.20)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const x = (((i * 80 - drift * 1.6) % 960) + 960) % 960 - 60;
    const y = STREAM.top + 18 + (i % 4) * STREAM.laneHeight;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 24, y - 6, x + 48, y);
    ctx.quadraticCurveTo(x + 72, y + 6, x + 96, y);
    ctx.stroke();
  }
}

// ---- the animals in the trees

const THROW_POSES = [{ frame: 2, until: 200 }, { frame: 3, until: 330 }, { frame: 4, until: 500 }, { frame: 5, until: 730 }];

export class Troop {
  constructor() { this.thrownAt = {}; }

  throwFrom(animal, now) { this.thrownAt[animal] = now; }

  poseOf(animal, now) {
    const sinceThrow = now - (this.thrownAt[animal] ?? -Infinity);
    return THROW_POSES.find(({ until }) => sinceThrow < until)?.frame ?? Math.floor(now / 750) % 2;
  }

  draw(ctx, levels, now) {
    const present = new Set(levels.flatMap(animalsAt));
    for (const animal of present) this.drawAnimal(ctx, animal, now);
  }

  drawAnimal(ctx, animal, now) {
    const sheet = ANIMALS[animal];
    const { x, y } = THROWERS[animal];
    const width = sheet.frameWidth / sheet.frameHeight * ANIMAL_HEIGHT;
    const top = y - ANIMAL_HEIGHT / 2;
    drawFrame(ctx, sheet, this.poseOf(animal, now), { x: x - width / 2, y: top, width, height: ANIMAL_HEIGHT });
    drawOutlined(ctx, SIGNS[animal], x, top - 4, { font: 'bold 18px Arial', color: '#FFE08A' });
  }
}

export function drawOutlined(ctx, text, x, y, { font, color, align = 'center', width = 3 }) {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.strokeStyle = '#111';
  ctx.lineWidth = width;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// ---- the vine swingers

const SWING_SPEED = 0.24;
const SWING_FRAME_MS = 630;

class Swinger {
  constructor(sheet, { height, startX, direction, frames, chooseY }) {
    Object.assign(this, { sheet, height, startX, direction, frames, chooseY });
    this.restUntilNextSwing(4000);
  }

  restUntilNextSwing(ms) {
    this.elapsed = -ms;
    this.y = this.chooseY();
  }

  draw(ctx, ms) {
    this.elapsed += ms;
    if (this.elapsed < 0) return;
    const frame = Math.floor(this.elapsed / SWING_FRAME_MS);
    const x = this.startX + this.direction * SWING_SPEED * this.elapsed;
    if (frame >= this.frames || x < -200 || x > 900) return this.restUntilNextSwing(5000 + Math.random() * 11000);
    const width = this.sheet.frameWidth / this.sheet.frameHeight * this.height;
    drawFrame(ctx, this.sheet, frame, { x, y: this.y, width, height: this.height });
  }
}

export const newSwingers = () => [
  new Swinger(HERO, { height: 110, startX: -150, direction: 1, frames: 4, chooseY: () => 25 + Math.random() * 110 }),
  new Swinger(HEROINE, { height: 154, startX: 860, direction: -1, frames: 4, chooseY: () => 0 }),
];
