import { HEIGHT, WIDTH } from './falling.js';
import { drawShip } from './ships.js';

export const SHIP_Y = 545;
const MUZZLE_Y = 525;
const BULLET_SPEED = 0.54;

// A hidden page draws nothing, so anything started there would pile up until it is shown again.
const isWatched = () => !document.hidden;

const stars = Array.from({ length: 120 }, () => ({
  x: Math.random() * WIDTH, y: Math.random() * HEIGHT, radius: Math.random() * 1.5 + 0.3, alpha: Math.random() * 0.7 + 0.3,
}));

export function drawSpace(ctx) {
  ctx.fillStyle = '#060817';
  ctx.fillRect(-10, -10, WIDTH + 20, HEIGHT + 20);
  for (const { x, y, radius, alpha } of stars) drawDot(ctx, x, y, radius, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = 'rgba(100,120,200,0.25)';
  ctx.fillRect(0, 560, WIDTH, 1);
}

function drawDot(ctx, x, y, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

export function drawWord(ctx, { text, x, y, color, isClaimed, isFrozen }, now) {
  ctx.save();
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(text).width + 28;
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 17, width, 34, 7);
  ctx.fillStyle = '#0d0f24';
  ctx.fill();
  ctx.strokeStyle = isFrozen ? '#ffcc44' : color;
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = isFrozen ? 16 + 6 * Math.sin(now / 120) : isClaimed ? 8 : 0;
  ctx.lineWidth = isFrozen || isClaimed ? 3 : 2;
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = isFrozen ? '#ffcc44' : '#fff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawPlayerShip(ctx, ship, isMine) {
  ctx.save();
  if (!isMine) ctx.globalAlpha = ship.away ? 0.2 : 0.55;
  drawShip(ctx, { ...ship, y: SHIP_Y, scale: isMine ? 1 : 0.55, hasEngine: isMine });
  ctx.fillStyle = ship.color;
  ctx.font = isMine ? '13px system-ui' : '11px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(ship.away ? `${ship.name} (away)` : ship.name, ship.x, 575);
  ctx.restore();
}

export class Bullets {
  constructor() { this.flying = []; }

  fire(x, color, isMine) { if (isWatched()) this.flying.push({ x, y: MUZZLE_Y, tail: MUZZLE_Y, color, isMine }); }
  clear() { this.flying = []; }
  get mine() { return this.flying.filter(bullet => bullet.isMine); }

  advance(ms, onPath) {
    this.flying = this.flying.filter(bullet => {
      bullet.tail = bullet.y;
      bullet.y -= BULLET_SPEED * ms;
      return bullet.y > -20 && !(bullet.isMine && onPath(bullet));
    });
  }

  draw(ctx) {
    for (const { x, y, color, isMine } of this.flying) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, isMine ? 3 : 1.5, isMine ? 8 : 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Captions that rise and fade, bursts of sparks, and a shaken screen.
export class Effects {
  constructor() { this.clear(); }

  clear() {
    this.captions = [];
    this.sparks = [];
    this.shakeLeft = 0;
  }

  caption(text, color, y = 200, x = WIDTH / 2) { if (isWatched()) this.captions.push({ text, color, x, y, life: 1600, lasts: 1600 }); }
  shake(ms) { this.shakeLeft = ms; }

  burst(x, y, color) {
    if (!isWatched()) return;
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.1 + Math.random() * 0.35;
      this.sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 0.08, color: [color, '#ffaa00', '#ffffff'][i % 3], life: 1000, lasts: 1000 });
    }
  }

  advance(ms) {
    this.shakeLeft = Math.max(0, this.shakeLeft - ms);
    for (const item of [...this.captions, ...this.sparks]) item.life -= ms;
    this.captions = this.captions.filter(({ life }) => life > 0);
    this.sparks = this.sparks.filter(({ life }) => life > 0);
    for (const spark of this.sparks) {
      spark.x += spark.vx * ms;
      spark.y += spark.vy * ms;
      spark.vy += 0.0005 * ms;
    }
  }

  get jolt() { return this.shakeLeft > 0 ? (Math.random() - 0.5) * 8 : 0; }

  draw(ctx) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 20px system-ui';
    for (const { x, y, color, life, lasts } of this.sparks) {
      ctx.globalAlpha = life / lasts;
      drawDot(ctx, x, y, 3 * life / lasts, color);
    }
    for (const { text, color, x, y, life, lasts } of this.captions) {
      ctx.globalAlpha = Math.min(1, 2 * life / lasts);
      ctx.fillStyle = color;
      ctx.fillText(text, Math.max(170, Math.min(WIDTH - 170, x)), y - 40 * (1 - life / lasts));
    }
    ctx.globalAlpha = 1;
  }
}
