import { bakeDrawnSurface, bakePlateSurface } from './relief.js';
import { buildPalette, surfaceInk, glowInk, translatedContext, MATERIALS } from './materials.js';
import { uploadSurface } from './pipelines.js';
import { fx } from './fxState.js';

function redraw(w, h, draw, translate) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  draw(translatedContext(ctx, translate));
  return ctx.getImageData(0, 0, w, h).data;
}

// Attach lighting data to a texture that was drawn in code. `draw(ctx)` must
// repeat exactly what produced the texture's canvas, transform included.
export function attachDrawnSurface(scene, key, draw, { surface, unit, fallback = 'cloth' }) {
  if (!fx.supported) return;
  const texture = scene.textures.get(key);
  const canvas = texture.getSourceImage();
  const { width: w, height: h } = canvas;
  const palette = buildPalette(surface);
  const color = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const material = redraw(w, h, draw, surfaceInk(palette, MATERIALS[fallback]));
  const glow = surface.glow ? redraw(w, h, draw, glowInk(palette)) : null;
  attach(scene, texture, bakeDrawnSurface({ color, material, glow, w, h, unit }), w, h);
}

// Attach lighting data to a painted plate, derived from the painting `srcKey`.
export function attachPlateSurface(scene, keys, srcKey, opts) {
  if (!fx.supported) return;
  const image = scene.textures.get(srcKey).getSourceImage();
  const canvas = document.createElement('canvas');
  const w = canvas.width = image.width;
  const h = canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const data = bakePlateSurface({ color: ctx.getImageData(0, 0, w, h).data, w, h, ...opts });
  // One upload shared by every layer cut from the plate.
  const [first, ...rest] = keys.map(key => scene.textures.get(key));
  attach(scene, first, data, w, h);
  for (const texture of rest) texture.surface = first.surface;
}

function attach(scene, texture, data, w, h) {
  const { renderer } = scene.sys.game;
  const surface = uploadSurface(renderer, data, w, h);
  texture.surface = surface;
  texture.manager.once(`removetexture-${texture.key}`, () => renderer.deleteTexture(surface));
}
