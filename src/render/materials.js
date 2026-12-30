import { originOf } from '../art/vector/kit.js';

// What a drawing's colours are made of. A drawing declares which palette
// colours belong to which material (`surface: { steel: [STEEL, ...] }`); the
// same draw function is then run again through a context that paints material
// values instead of colours, so geometry never has to be authored twice.
export const MATERIALS = {
  steel: { metal: 1, rough: 0.3 },
  iron: { metal: 1, rough: 0.48 },
  mail: { metal: 1, rough: 0.42 },
  gold: { metal: 1, rough: 0.26 },
  paintedSteel: { metal: 0.6, rough: 0.42 },
  lacquer: { metal: 0, rough: 0.2 },
  leather: { metal: 0, rough: 0.58 },
  polymer: { metal: 0, rough: 0.52 },
  skin: { metal: 0, rough: 0.55 },
  bone: { metal: 0, rough: 0.5 },
  hair: { metal: 0, rough: 0.66 },
  wood: { metal: 0, rough: 0.72 },
  stone: { metal: 0, rough: 0.8 },
  cloth: { metal: 0, rough: 0.92 },
  fur: { metal: 0, rough: 0.98 },
  blood: { metal: 0, rough: 0.16 },
  glow: { metal: 0, rough: 0.6, emissive: true },
};

export function buildPalette(surface = {}) {
  const palette = new Map();
  for (const [name, colors] of Object.entries(surface)) {
    if (!MATERIALS[name]) throw new Error(`Unknown material "${name}"`);
    for (const color of colors) palette.set(color, MATERIALS[name]);
  }
  return palette;
}

// The material of a colour, following darken()/lighten() back to the palette
// colour it was mixed from.
export function materialOf(color, palette, fallback = MATERIALS.cloth) {
  for (let c = color, i = 0; c && i < 8; c = originOf(c), i++) {
    if (palette.has(c)) return palette.get(c);
  }
  return fallback;
}

const HEX = /^#[0-9a-f]{6}$/i;
const luminance = c => (parseInt(c.slice(1, 3), 16) * 0.3 + parseInt(c.slice(3, 5), 16) * 0.59 + parseInt(c.slice(5, 7), 16) * 0.11) / 255;
const CLEAR = 'rgba(0,0,0,0)';

// Colour translators for the two extra passes. `use` is 'fill', 'stroke' or
// 'gradient' (glow() is the only thing drawn with gradients).
export function surfaceInk(palette, fallback) {
  return (color, use) => {
    if (use === 'gradient') return CLEAR;
    if (!HEX.test(color)) return use === 'stroke' ? 'rgb(0,230,20)' : CLEAR;
    // A plain white dab is a painted highlight, not a material.
    if (color.toLowerCase() === '#ffffff' && !palette.has(color)) return CLEAR;
    const m = materialOf(color, palette, fallback);
    const relief = use === 'fill' ? 150 : luminance(color) < 0.22 ? 20 : 235;
    return `rgb(${Math.round(m.metal * 255)},${Math.round(m.rough * 255)},${relief})`;
  };
}

export function glowInk(palette) {
  return (color, use) => {
    if (use === 'gradient') return `#ffffff${color.length === 9 ? color.slice(7) : ''}`;
    return HEX.test(color) && materialOf(color, palette).emissive ? '#ffffff' : '#000000';
  };
}

// A 2D context that draws the same shapes in translated colours.
export function translatedContext(ctx, translate) {
  return new Proxy(ctx, {
    get(target, key) {
      const value = target[key];
      if (typeof value !== 'function') return value;
      if (key === 'createRadialGradient' || key === 'createLinearGradient') {
        return (...args) => {
          const gradient = target[key](...args);
          return { gradient, addColorStop: (offset, color) => gradient.addColorStop(offset, translate(color, 'gradient')) };
        };
      }
      return value.bind(target);
    },
    set(target, key, value) {
      if (key === 'fillStyle' || key === 'strokeStyle') {
        target[key] = value?.gradient ?? translate(value, key === 'fillStyle' ? 'fill' : 'stroke');
      } else {
        target[key] = value;
      }
      return true;
    },
  });
}
