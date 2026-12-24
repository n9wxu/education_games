// Outlines drawn around 0,0 with the nose up.
export const SHIP_SHAPES = [
  // 0: Classic rocket
  c => { c.moveTo(0,-22);c.lineTo(14,10);c.lineTo(6,6);c.lineTo(0,14);c.lineTo(-6,6);c.lineTo(-14,10); },
  // 1: Wide delta wing
  c => { c.moveTo(0,-20);c.lineTo(22,12);c.lineTo(10,8);c.lineTo(0,14);c.lineTo(-10,8);c.lineTo(-22,12); },
  // 2: Dart/needle
  c => { c.moveTo(0,-26);c.lineTo(6,14);c.lineTo(0,10);c.lineTo(-6,14); },
  // 3: Hawk (swept wings)
  c => { c.moveTo(0,-18);c.lineTo(6,-6);c.lineTo(20,14);c.lineTo(10,8);c.lineTo(0,12);c.lineTo(-10,8);c.lineTo(-20,14);c.lineTo(-6,-6); },
  // 4: Shuttle (boxy)
  c => { c.moveTo(-9,-18);c.lineTo(9,-18);c.lineTo(13,10);c.lineTo(9,14);c.lineTo(-9,14);c.lineTo(-13,10); },
  // 5: Crescent (arc body)
  c => { c.arc(0,-4,18,Math.PI*1.15,Math.PI*1.85,false);c.lineTo(0,-22);c.arc(0,-4,10,Math.PI*1.85,Math.PI*1.15,true); },
  // 6: Stealth diamond
  c => { c.moveTo(0,-22);c.lineTo(18,0);c.lineTo(8,14);c.lineTo(-8,14);c.lineTo(-18,0); },
  // 7: Saucer
  c => { c.ellipse(0,4,18,8,0,0,Math.PI*2);c.moveTo(-8,-4);c.ellipse(0,-4,8,8,0,0,Math.PI*2); },
  // 8: Bat wing
  c => { c.moveTo(0,-14);c.lineTo(6,-4);c.lineTo(26,6);c.lineTo(18,14);c.lineTo(8,8);c.lineTo(0,12);c.lineTo(-8,8);c.lineTo(-18,14);c.lineTo(-26,6);c.lineTo(-6,-4); },
  // 9: Twin engine
  c => { c.moveTo(0,-20);c.lineTo(4,-4);c.lineTo(14,-2);c.lineTo(16,14);c.lineTo(10,10);c.lineTo(4,12);c.lineTo(-4,12);c.lineTo(-10,10);c.lineTo(-16,14);c.lineTo(-14,-2);c.lineTo(-4,-4); },
  // 10: Arrowhead
  c => { c.moveTo(0,-24);c.lineTo(12,6);c.lineTo(6,2);c.lineTo(6,14);c.lineTo(-6,14);c.lineTo(-6,2);c.lineTo(-12,6); },
  // 11: Dagger
  c => { c.moveTo(0,-26);c.lineTo(8,4);c.lineTo(14,14);c.lineTo(6,10);c.lineTo(0,14);c.lineTo(-6,10);c.lineTo(-14,14);c.lineTo(-8,4); },
  // 12: Boomerang V
  c => { c.moveTo(-24,14);c.lineTo(-10,-4);c.lineTo(0,-20);c.lineTo(10,-4);c.lineTo(24,14);c.lineTo(14,10);c.lineTo(0,-8);c.lineTo(-14,10); },
  // 13: Spike fighter
  c => { c.moveTo(0,-22);c.lineTo(4,-8);c.lineTo(20,-12);c.lineTo(8,2);c.lineTo(14,14);c.lineTo(0,6);c.lineTo(-14,14);c.lineTo(-8,2);c.lineTo(-20,-12);c.lineTo(-4,-8); },
  // 14: X-wing
  c => { c.moveTo(0,-22);c.lineTo(4,-4);c.lineTo(22,-16);c.lineTo(10,0);c.lineTo(22,16);c.lineTo(4,4);c.lineTo(0,16);c.lineTo(-4,4);c.lineTo(-22,16);c.lineTo(-10,0);c.lineTo(-22,-16);c.lineTo(-4,-4); },
  // 15: Diamond fighter
  c => { c.moveTo(0,-24);c.lineTo(14,0);c.lineTo(8,8);c.lineTo(0,16);c.lineTo(-8,8);c.lineTo(-14,0); },
];

export function drawShip(ctx, { x, y, ship, color, scale = 1, hasEngine = false }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.shadowColor = color;
  ctx.shadowBlur = 10 * scale;
  ctx.fillStyle = color;
  ctx.beginPath();
  (SHIP_SHAPES[ship] ?? SHIP_SHAPES[0])(ctx);
  ctx.closePath();
  ctx.fill();
  ctx.shadowBlur = 0;
  drawOval(ctx, -5, 3, 5, 'rgba(255,255,255,0.65)');
  if (hasEngine) drawOval(ctx, 14, 4, 7, `rgba(255,180,60,${0.6 + Math.random() * 0.4})`);
  ctx.restore();
}

function drawOval(ctx, y, width, height, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, y, width, height, 0, 0, Math.PI * 2);
  ctx.fill();
}
