import { BIRD, GATOR, GREEN_APPLE, RED_APPLES, drawFrame, drawPart } from './pictures.js';
import { APPLE_SPEED, FLIGHT_MS, LANES, STEAL_ZONE, THROWERS } from './rules.js';
import { HEIGHT, SCOREBOARD_X, STREAM, WIDTH, drawOutlined } from './scenery.js';

const MY_ROW = LANES - 1;
const GATOR_X = 60;
const GATOR_SIZE = { width: 106, height: 217 };
const WATERLINE = 378 / 724;
const BADGE = { x: 38, y: 127 };
const APPLE_SIZE = 42;
const RED_APPLE_FRAME = { monkey: 0, gorilla: 1, orangutan: 3 };

const rowY = row => STREAM.top + (row + 0.5) * STREAM.laneHeight;
export const MOUTH_Y = rowY(MY_ROW);

// Everyone sees their own lane at the bottom, nearest to them.
export const rowOf = (lane, myLane) => (lane === myLane ? MY_ROW : lane - (lane > myLane ? 1 : 0));

// ---- apples

export function moveApples(apples, ms) {
  for (const apple of apples) {
    if (apple.flightLeft > 0) apple.flightLeft = Math.max(0, apple.flightLeft - ms);
    else apple.x -= APPLE_SPEED * ms;
  }
}

export function drawApple(ctx, apple, myLane, now) {
  const waterY = rowY(rowOf(apple.lane, myLane));
  if (apple.flightLeft > 0) return drawFlyingApple(ctx, apple, waterY);
  const y = waterY + Math.sin(now * 0.003 + apple.id * 0.8) * 2;
  drawAppleAt(ctx, apple, apple.x, y, 1);
  drawOutlined(ctx, apple.problem, apple.x, y + 5, { font: 'bold 15px Arial', color: '#fff' });
}

function drawFlyingApple(ctx, apple, waterY) {
  const progress = 1 - apple.flightLeft / FLIGHT_MS;
  const from = THROWERS[apple.animal];
  const x = from.x + (apple.x - from.x) * progress;
  const y = from.y + (waterY - from.y) * progress - Math.sin(progress * Math.PI) * 80;
  const scale = 0.25 + 0.75 * progress;
  drawAppleAt(ctx, apple, x, y, scale);
  if (progress > 0.65) drawOutlined(ctx, apple.problem, x, y + 6 * scale, { font: `bold ${Math.round(17 * scale)}px Arial`, color: '#fff' });
}

function drawAppleAt(ctx, { animal }, x, y, scale) {
  const size = APPLE_SIZE * scale;
  const place = { x: x - size / 2, y: y - size / 2, width: size, height: size };
  if (animal === 'parrot') drawFrame(ctx, GREEN_APPLE, 0, place);
  else drawFrame(ctx, RED_APPLES, RED_APPLE_FRAME[animal], place);
}

// ---- gators

export function drawMyGator(ctx, player, mood) {
  const top = MOUTH_Y - GATOR_SIZE.height * WATERLINE;
  const frame = GATOR.frames[mood];
  drawPart(ctx, GATOR, { ...frame, height: GATOR.height }, { x: GATOR_X, y: top, ...GATOR_SIZE });
  drawBadge(ctx, player.target, GATOR_X + BADGE.x, top + BADGE.y, 18);
}

function drawBadge(ctx, number, x, y, radius) {
  ctx.fillStyle = '#4a7c20';
  ctx.strokeStyle = '#c8a000';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  const size = Math.round(radius * [1.4, 1.05, 0.78][String(number).length - 1]);
  drawOutlined(ctx, number, x, y + size * 0.36, { font: `bold ${size}px Arial`, color: '#FFD700' });
}

export function drawOtherGator(ctx, player, myLane) {
  const y = rowY(rowOf(player.lane, myLane));
  ctx.save();
  if (player.away || !player.playing) ctx.globalAlpha = 0.4;
  drawGatorFace(ctx, 80, y, 18);
  drawBadge(ctx, player.target, 114, y, 13);
  drawOutlined(ctx, player.score, 56, y - 3, { font: 'bold 13px Arial', color: '#FFD700', align: 'right', width: 2 });
  drawOutlined(ctx, player.away ? 'away' : player.name, 56, y + 11, { font: '11px Arial', color: '#fff', align: 'right', width: 2 });
  if (player.canSteal) drawOutlined(ctx, '★', 134, y + 5, { font: 'bold 15px Arial', color: '#FFD700' });
  ctx.restore();
}

export function drawGatorFace(ctx, x, y, radius) {
  const circle = (dx, dy, size, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + dx * radius, y + dy * radius, size * radius, 0, Math.PI * 2);
    ctx.fill();
  };
  circle(0, 0, 1, '#3a9a20');
  ctx.fillStyle = '#5ab830';
  ctx.beginPath();
  ctx.ellipse(x, y + radius * 0.22, radius * 0.68, radius * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const side of [-0.32, 0.32]) {
    circle(side, -0.2, 0.26, '#FFD700');
    circle(side, -0.2, 0.13, '#111');
  }
}

// ---- stealing and the bird

export function drawStealZone(ctx, now) {
  ctx.save();
  ctx.globalAlpha = 0.28 + 0.22 * Math.sin(now * 0.007);
  ctx.fillStyle = '#FFD700';
  ctx.fillRect(STEAL_ZONE.left, STREAM.top + 2, STEAL_ZONE.right - STEAL_ZONE.left, MY_ROW * STREAM.laneHeight - 4);
  ctx.restore();
}

export function drawBird(ctx, { lane, seenAt }, myLane, now) {
  const age = now - seenAt;
  const x = WIDTH + 60 - age * 0.36;
  const size = { width: 48, height: 192 };
  ctx.save();
  ctx.translate(x + size.width, 0);
  ctx.scale(-1, 1);
  drawFrame(ctx, BIRD, Math.floor(age / 130) % 6, { x: 0, y: rowY(rowOf(lane, myLane)) - size.height / 2, ...size });
  ctx.restore();
}

// ---- the numbers on the screen

export function drawHud(ctx, player, eaten) {
  ctx.fillStyle = 'rgba(0,0,0,0.62)';
  ctx.fillRect(2, 2, 160, 100);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = 'bold 13px Arial';
  ctx.fillText(player.name, 8, 18);
  drawOutlined(ctx, `Lv.${player.level}`, 8, 54, { font: 'bold 36px Arial', color: '#FFD700', align: 'left' });
  drawOutlined(ctx, player.score, 8, 90, { font: 'bold 26px Arial', color: '#fff', align: 'left' });
  drawEatenApples(ctx, player.levelApples, eaten);
  drawLives(ctx, player.lives);
  drawStreak(ctx, player.streak);
}

function drawEatenApples(ctx, count, eaten) {
  for (let i = 0; i < 5; i++) {
    const x = SCOREBOARD_X - 8 - 13 - (4 - i) * 32;
    if (i < count) drawAppleAt(ctx, { animal: eaten[i] ?? 'monkey' }, x, 24, 0.8);
    else drawEmptyRing(ctx, x, 24, 13);
  }
}

function drawLives(ctx, lives) {
  for (let i = 0; i < 3; i++) {
    const x = 545 + i * 26;
    if (i < lives) drawGatorFace(ctx, x, 24, 10);
    else drawEmptyRing(ctx, x, 24, 10);
  }
}

function drawStreak(ctx, streak) {
  for (let i = 0; i < 3; i++) {
    if (i >= streak) drawEmptyRing(ctx, 545 + i * 15, 44, 4);
    else {
      ctx.fillStyle = '#FFD700';
      ctx.beginPath();
      ctx.arc(545 + i * 15, 44, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawEmptyRing(ctx, x, y, radius) {
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
}

export function drawScoreboard(ctx, players, runs) {
  const entries = [
    ...players.map(({ name, score, level }) => ({ name, score, note: `level ${level}`, isHere: true })),
    ...runs.map(({ name, score, date }) => ({ name, score, note: date, isHere: false })),
  ].sort((a, b) => b.score - a.score).slice(0, 10);
  drawOutlined(ctx, 'SCORES', (SCOREBOARD_X + WIDTH) / 2, 20, { font: 'bold 14px Arial', color: '#FFD700' });
  entries.forEach((entry, i) => drawScore(ctx, entry, i, 46 + i * (HEIGHT - 50) / 10));
}

function drawScore(ctx, { name, score, note, isHere }, index, y) {
  if (isHere) {
    ctx.fillStyle = 'rgba(255,255,120,0.14)';
    ctx.fillRect(SCOREBOARD_X + 2, y - 15, WIDTH - SCOREBOARD_X - 4, 34);
  }
  ctx.fillStyle = isHere ? '#FFFF88' : 'rgba(255,255,255,0.8)';
  ctx.font = 'bold 13px Arial';
  ctx.textAlign = 'left';
  ctx.fillText(`${index + 1}. ${name}`, SCOREBOARD_X + 6, y, 92);
  ctx.textAlign = 'right';
  ctx.fillText(score, WIDTH - 6, y);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = '11px Arial';
  ctx.fillText(note, WIDTH - 6, y + 13);
}
