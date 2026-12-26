// Frame positions are measured on the full-size originals in games/math/public/assets.
const picture = (name, originalWidth, format = 'png') => {
  const image = new Image();
  image.src = new URL(`./art/${name}.${format}`, import.meta.url);
  return { image, originalWidth };
};

const strip = (name, originalWidth, frameWidth, frameHeight) => ({
  ...picture(name, originalWidth), frameWidth, frameHeight,
});

export const GATOR = {
  ...picture('alligator', 2172),
  height: 724,
  frames: {
    idle: { x: 18, width: 353 }, open: { x: 1103, width: 340 },
    goodEat: { x: 1459, width: 355 }, badEat: { x: 1814, width: 353 },
  },
};
export const BACKGROUND = { ...picture('background', 2244, 'jpg'), width: 2244, height: 701 };
export const RED_APPLES = strip('apples', 2508, 627, 627);
export const GREEN_APPLE = strip('apple_green', 1254, 1254, 1254);
export const BIRD = strip('bird', 1536, 256, 1024);
export const HERO = strip('hero', 2800, 700, 724);
export const HEROINE = strip('heroine', 2500, 500, 793);
export const ANIMALS = {
  monkey: strip('monkey', 2508, 418, 627),
  gorilla: strip('gorilla', 2660, 443, 591),
  orangutan: strip('orangutan', 2631, 438, 598),
  parrot: strip('parrot', 2172, 362, 724),
};

export function drawPart(ctx, { image, originalWidth }, from, to) {
  if (!image.complete || !image.naturalWidth) return;
  const scale = image.naturalWidth / originalWidth;
  ctx.drawImage(image, from.x * scale, 0, from.width * scale, from.height * scale, to.x, to.y, to.width, to.height);
}

export function drawFrame(ctx, sheet, index, to) {
  drawPart(ctx, sheet, { x: index * sheet.frameWidth, width: sheet.frameWidth, height: sheet.frameHeight }, to);
}
