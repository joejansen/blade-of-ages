// Turns flat ink-and-cel art into surface data the lighting shader can use.
//
// The art is outlined in ink, so every inked line is treated as a groove and
// every cell between lines is inflated into a rounded form, on top of a
// broader rounding of the whole silhouette. The slope of that height field is
// the normal map. Pure functions over pixel arrays; no canvas, no WebGL.
//
// Packed surface texel (RGBA8, never premultiplied):
//   R, G  normal x (right) and y (down), 128 = flat
//   B     roughness
//   A     0 dielectric, 128 metal, 255 emissive (plates: a plain glow mask)

export const SURFACE_FLAT = [128, 128, 217, 0];
export const METAL_CODE = 128;

const ORTHO = 1;
const DIAGONAL = Math.SQRT2;

// Distance in pixels from each pixel to the nearest set mask pixel, capped at
// `max` (two-pass chamfer). Pixels off the edge of the image count as set
// when `border` is true.
export function distanceField(mask, w, h, max, border = true) {
  const d = new Float32Array(w * h);
  const edge = border ? 0 : max;
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? edge : d[y * w + x]);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      d[i] = mask[i] ? 0 : Math.min(max,
        at(x - 1, y) + ORTHO, at(x, y - 1) + ORTHO, at(x - 1, y - 1) + DIAGONAL, at(x + 1, y - 1) + DIAGONAL);
    }
  }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--, i--) {
      d[i] = Math.min(d[i],
        at(x + 1, y) + ORTHO, at(x, y + 1) + ORTHO, at(x + 1, y + 1) + DIAGONAL, at(x - 1, y + 1) + DIAGONAL);
    }
  }
  return d;
}

// Rounded cross-section: rises steeply off the edge, level at `radius`.
export function inflate(d, radius) {
  const t = Math.min(1, d / radius);
  return radius * 0.6 * (1 - (1 - t) * (1 - t));
}

// Tileable-enough value noise, fixed so a surface bakes the same every time.
const LATTICE = 64;
const lattice = new Float32Array(LATTICE * LATTICE);
for (let i = 0, s = 0x9e3779b9; i < lattice.length; i++) {
  s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5 | 0;
  lattice[i] = ((s ^ (s >>> 13)) >>> 0) / 4294967296;
}
export function noise(x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  let fx = x - x0;
  let fy = y - y0;
  fx *= fx * (3 - 2 * fx);
  fy *= fy * (3 - 2 * fy);
  const m = LATTICE - 1;
  const a = lattice[(y0 & m) * LATTICE + (x0 & m)];
  const b = lattice[(y0 & m) * LATTICE + ((x0 + 1) & m)];
  const c = lattice[((y0 + 1) & m) * LATTICE + (x0 & m)];
  const d = lattice[((y0 + 1) & m) * LATTICE + ((x0 + 1) & m)];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}

// Fine grain a material carries on top of its form, in pixels of height.
// (u, v) are in drawing units.
export function microRelief(metal, rough, u, v) {
  if (metal > 0.8) return (noise(u * 0.55, v * 0.55) - 0.5) * 1.5; // hammered plate
  if (rough > 0.86) return Math.sin(u * 5.2) * Math.sin(v * 5.2) * 0.22; // woven cloth
  if (rough > 0.5) return (noise(u * 2.1, v * 2.1) - 0.5) * 0.5; // hide, wood, skin
  return 0; // lacquer, glass
}

// Slopes of a height field packed as surface normals into `out`.
export function packNormals(height, w, h, strength, out) {
  const at = (x, y) => height[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const gx = (at(x + 1, y) - at(x - 1, y)) * 0.5 * strength;
      const gy = (at(x, y + 1) - at(x, y - 1)) * 0.5 * strength;
      const k = 127 / Math.sqrt(gx * gx + gy * gy + 1);
      out[i * 4] = Math.round(128 - gx * k);
      out[i * 4 + 1] = Math.round(128 - gy * k);
    }
  }
  return out;
}

function soften(height, w, h) {
  const out = new Float32Array(height.length);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const l = x > 0 ? height[i - 1] : height[i];
      const r = x < w - 1 ? height[i + 1] : height[i];
      const u = y > 0 ? height[i - w] : height[i];
      const d = y < h - 1 ? height[i + w] : height[i];
      out[i] = height[i] * 0.4 + (l + r + u + d) * 0.15;
    }
  }
  return out;
}

// Heights below this in the material pass are grooves; above RAISED, ridges.
const GROOVE = 70;
const RAISED = 195;

// Surface for a drawn part or prop.
//   color     RGBA pixels of the drawing (its alpha is the silhouette)
//   material  RGBA pixels of the material pass: R metal, G roughness,
//             B relief (see materials.js)
//   glow      RGBA pixels of the emissive pass (R), or null
//   unit      pixels per drawing unit
export function bakeDrawnSurface({ color, material, glow, w, h, unit }) {
  const n = w * h;
  const outside = new Uint8Array(n);
  const groove = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    outside[i] = color[i * 4 + 3] < 128 ? 1 : 0;
    groove[i] = outside[i] || material[i * 4 + 2] < GROOVE ? 1 : 0;
  }
  const cellRadius = 2.2 * unit;
  const formRadius = 5.5 * unit;
  const cells = distanceField(groove, w, h, cellRadius);
  const form = distanceField(outside, w, h, formRadius);
  let height = new Float32Array(n);
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const metal = material[i * 4] / 255;
    const rough = material[i * 4 + 1] / 255;
    const u = (i % w) / unit;
    const v = Math.floor(i / w) / unit;
    height[i] = inflate(cells[i], cellRadius) * 0.8 + inflate(form[i], formRadius) * 1.15
      + (material[i * 4 + 2] > RAISED ? unit * 0.14 : 0)
      + (groove[i] ? 0 : microRelief(metal, rough, u, v));
    // Plate is polished unevenly: worn bright here, dull there.
    const wear = (noise(u * 0.8 + 11, v * 0.8 + 5) - 0.5) * (metal > 0.5 ? 0.3 : 0.12);
    out[i * 4 + 2] = Math.round(255 * Math.max(0.08, Math.min(1, rough + wear)));
    const lit = glow ? glow[i * 4] / 255 : 0;
    out[i * 4 + 3] = Math.round(Math.max(metal * METAL_CODE, lit * 255));
  }
  height = soften(height, w, h);
  return packNormals(height, w, h, 1, out);
}

// Surface for a painted plate, read back from the painting itself: ink lines
// are grooves, lighter paint stands slightly proud, and (with `fires`) the
// painted flames and lamps are emissive.
export function bakePlateSurface({ color, w, h, fires = false }) {
  const n = w * h;
  const ink = new Uint8Array(n);
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    lum[i] = (color[i * 4] * 0.3 + color[i * 4 + 1] * 0.59 + color[i * 4 + 2] * 0.11) / 255;
    ink[i] = lum[i] < 0.14 ? 1 : 0;
  }
  const radius = 7;
  const cells = distanceField(ink, w, h, radius, false);
  let height = new Float32Array(n);
  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    height[i] = inflate(cells[i], radius) * 0.7 + lum[i] * 2.4;
    out[i * 4 + 2] = Math.round(255 * (0.78 - lum[i] * 0.2));
    if (fires) {
      const r = color[i * 4] / 255;
      const b = color[i * 4 + 2] / 255;
      const hot = Math.max(0, Math.min(1, (r - 0.86) * 9)) * Math.max(0, Math.min(1, (r - b - 0.28) * 4));
      out[i * 4 + 3] = Math.round(255 * hot);
    }
  }
  height = soften(height, w, h);
  return packNormals(height, w, h, 0.9, out);
}
