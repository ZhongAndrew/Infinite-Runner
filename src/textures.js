/**
 * Placeholder art, generated at runtime on a 2D canvas.
 *
 * The MVP intentionally ships zero image assets: every sprite here is a few
 * coloured shapes. Swapping in real artwork later only means replacing these
 * factory functions with texture loads — nothing else in the game reads them.
 */

import { CanvasTexture, LinearFilter, RepeatWrapping, SRGBColorSpace } from 'three';

/** Colour schemes for the player cat (index 0) and its followers. */
export const CAT_PALETTES = [
  { fur: '#ffb454', belly: '#ffe3b8', ear: '#ff8fa3', outline: '#7a4413' }, // player
  { fur: '#f2f2f4', belly: '#ffffff', ear: '#ffb3c1', outline: '#8d8d99' },
  { fur: '#5b5f6b', belly: '#c9ccd6', ear: '#ff9db0', outline: '#2f323c' },
  { fur: '#d9743c', belly: '#ffd9b0', ear: '#ff9db0', outline: '#7a3a12' },
  { fur: '#9d7be0', belly: '#e5d7ff', ear: '#ffb3c1', outline: '#503a80' },
  { fur: '#6fc7a1', belly: '#d5f5e6', ear: '#ffb3c1', outline: '#2c6b50' },
  { fur: '#f7d774', belly: '#fff3c9', ear: '#ff9db0', outline: '#8a6a12' },
  { fur: '#7ab6f0', belly: '#d6ecff', ear: '#ffb3c1', outline: '#2f5f8d' },
  { fur: '#e08fb8', belly: '#ffd9ea', ear: '#ff8fa3', outline: '#8a3f65' },
  { fur: '#a8846a', belly: '#e8d3c0', ear: '#ff9db0', outline: '#5a4331' },
  { fur: '#8fa3b8', belly: '#dce6f0', ear: '#ffb3c1', outline: '#4a5a6b' },
];

function createCanvas(size) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  return canvas;
}

function toTexture(canvas, { repeat = null } = {}) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.generateMipmaps = false;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
    texture.generateMipmaps = true;
    texture.minFilter = LinearFilter;
  }
  texture.needsUpdate = true;
  return texture;
}

/**
 * A chunky, front-facing cat drawn from primitives. Used as a billboard
 * sprite so the 3D scene keeps a 2D-character look (the "2.5D" of the PRD).
 */
export function makeCatTexture(paletteIndex = 0) {
  const palette = CAT_PALETTES[paletteIndex % CAT_PALETTES.length];
  const size = 128;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Tail — drawn first so it sits behind the body.
  ctx.strokeStyle = palette.fur;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(38, 96);
  ctx.quadraticCurveTo(14, 92, 18, 66);
  ctx.stroke();

  // Body.
  ctx.fillStyle = palette.fur;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 3;
  roundedRect(ctx, 36, 62, 56, 48, 20);
  ctx.fill();
  ctx.stroke();

  // Belly patch.
  ctx.fillStyle = palette.belly;
  ctx.beginPath();
  ctx.ellipse(64, 92, 17, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // Ears.
  ctx.fillStyle = palette.fur;
  ctx.strokeStyle = palette.outline;
  triangle(ctx, 42, 40, 56, 12, 64, 40);
  ctx.fill();
  ctx.stroke();
  triangle(ctx, 86, 40, 72, 12, 64, 40);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = palette.ear;
  triangle(ctx, 48, 38, 57, 21, 62, 38);
  ctx.fill();
  triangle(ctx, 80, 38, 71, 21, 66, 38);
  ctx.fill();

  // Head.
  ctx.fillStyle = palette.fur;
  ctx.strokeStyle = palette.outline;
  ctx.beginPath();
  ctx.ellipse(64, 46, 27, 24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes.
  ctx.fillStyle = '#2b2b33';
  ctx.beginPath();
  ctx.ellipse(54, 45, 4.2, 5.6, 0, 0, Math.PI * 2);
  ctx.ellipse(74, 45, 4.2, 5.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(55.6, 43, 1.5, 0, Math.PI * 2);
  ctx.arc(75.6, 43, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Nose + mouth.
  ctx.fillStyle = '#ff8fa3';
  triangle(ctx, 60.5, 54, 67.5, 54, 64, 58);
  ctx.fill();
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(64, 58);
  ctx.quadraticCurveTo(59, 63, 56, 59);
  ctx.moveTo(64, 58);
  ctx.quadraticCurveTo(69, 63, 72, 59);
  ctx.stroke();

  // Whiskers.
  ctx.lineWidth = 1.4;
  ctx.globalAlpha = 0.65;
  ctx.beginPath();
  ctx.moveTo(48, 52); ctx.lineTo(33, 49);
  ctx.moveTo(48, 56); ctx.lineTo(34, 58);
  ctx.moveTo(80, 52); ctx.lineTo(95, 49);
  ctx.moveTo(80, 56); ctx.lineTo(94, 58);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Front paws.
  ctx.fillStyle = palette.belly;
  ctx.strokeStyle = palette.outline;
  ctx.lineWidth = 2;
  roundedRect(ctx, 44, 100, 14, 11, 5);
  ctx.fill();
  ctx.stroke();
  roundedRect(ctx, 70, 100, 14, 11, 5);
  ctx.fill();
  ctx.stroke();

  return toTexture(canvas);
}

/** The collectible: a stylised fish. */
export function makeFishTexture() {
  const size = 96;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');

  ctx.lineJoin = 'round';

  // Glow so it reads against the dark road.
  const glow = ctx.createRadialGradient(48, 48, 6, 48, 48, 46);
  glow.addColorStop(0, 'rgba(255, 226, 150, 0.55)');
  glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Tail.
  ctx.fillStyle = '#f4913f';
  ctx.strokeStyle = '#8a4410';
  ctx.lineWidth = 3;
  triangle(ctx, 22, 48, 8, 32, 8, 64);
  ctx.fill();
  ctx.stroke();

  // Body.
  ctx.fillStyle = '#ffb454';
  ctx.beginPath();
  ctx.ellipse(52, 48, 30, 19, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Fin + stripes.
  ctx.fillStyle = '#f4913f';
  triangle(ctx, 46, 30, 60, 30, 52, 18);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(138, 68, 16, 0.5)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(46, 34); ctx.lineTo(42, 62);
  ctx.moveTo(58, 33); ctx.lineTo(55, 63);
  ctx.stroke();

  // Eye.
  ctx.fillStyle = '#2b2b33';
  ctx.beginPath();
  ctx.arc(70, 43, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(71.4, 41.6, 1.4, 0, Math.PI * 2);
  ctx.fill();

  return toTexture(canvas);
}

/**
 * Tiling road surface: asphalt, solid edge lines and dashed lane dividers.
 * `repeatY` must stay an integer so the dash pattern lines up across the
 * seams between pooled track segments.
 */
export function makeRoadTexture(repeatY = 2) {
  const size = 256;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#3c414d';
  ctx.fillRect(0, 0, size, size);

  // Subtle horizontal banding for a bit of surface noise.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
  for (let y = 0; y < size; y += 16) {
    if ((y / 16) % 2 === 0) ctx.fillRect(0, y, size, 8);
  }

  // Solid edge lines.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(5, 0, 6, size);
  ctx.fillRect(size - 11, 0, 6, size);

  // Dashed lane dividers at the 1/3 and 2/3 marks.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  const dash = 44;
  for (const x of [size / 3 - 2.5, (size * 2) / 3 - 2.5]) {
    for (let y = 0; y < size; y += dash * 2) {
      ctx.fillRect(x, y, 5, dash);
    }
  }

  return toTexture(canvas, { repeat: [1, repeatY] });
}

/** Soft round blob used as a fake contact shadow under each cat. */
export function makeShadowTexture() {
  const size = 64;
  const canvas = createCanvas(size);
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.45)');
  gradient.addColorStop(0.6, 'rgba(0, 0, 0, 0.18)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return toTexture(canvas);
}

/* ------------------------------ helpers ------------------------------ */

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function triangle(ctx, x1, y1, x2, y2, x3, y3) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.closePath();
}
