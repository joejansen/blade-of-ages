import * as THREE from 'three';

// Surfaces generated at load: a height field and colour per texel, baked to
// the three maps a physically based material reads (colour, normal, and
// occlusion/roughness/metalness packed into one). They stand in for scanned
// textures, which can replace any of them through the same three maps.

export function hash(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const wrap = (v, period) => ((v % period) + period) % period;
const smooth = t => t * t * (3 - 2 * t);
const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
const mix = (a, b, t) => a + (b - a) * t;

// Value noise that repeats every `period` cells, so textures tile.
function noise(x, y, period, seed) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const a = hash(wrap(x0, period), wrap(y0, period), seed);
  const b = hash(wrap(x0 + 1, period), wrap(y0, period), seed);
  const c = hash(wrap(x0, period), wrap(y0 + 1, period), seed);
  const d = hash(wrap(x0 + 1, period), wrap(y0 + 1, period), seed);
  return mix(mix(a, b, sx), mix(c, d, sx), sy);
}

// Fractal noise over the unit square, 0..1.
export function fbm(u, v, freq = 4, octaves = 5, seed = 1) {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0, f = freq; o < octaves; o++, f *= 2, amp *= 0.5) {
    sum += amp * noise(u * f, v * f, f, seed + o * 17);
    total += amp;
  }
  return sum / total;
}

// Nearest and second-nearest feature points on a jittered, tiling grid.
function cells(u, v, nx, ny, seed, jitter = 0.8) {
  const x = u * nx;
  const y = v * ny;
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  let f1 = 9;
  let f2 = 9;
  let id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const gx = cx + i;
    const gy = cy + j;
    const wx = wrap(gx, nx);
    const wy = wrap(gy, ny);
    const px = gx + 0.5 + (hash(wx, wy, seed) - 0.5) * jitter;
    const py = gy + 0.5 + (hash(wx, wy, seed + 7) - 0.5) * jitter;
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = hash(wx, wy, seed + 13); } else if (d < f2) f2 = d;
  }
  return { edge: f2 - f1, id };
}

const toSRGB = v => Math.round(255 * Math.min(1, Math.max(0, v)) ** (1 / 2.2));
const byte = v => Math.round(255 * Math.min(1, Math.max(0, v)));

// texel(u, v) returns { h, c: [r, g, b] linear, rough, metal, ao, a }; `a`
// is opacity, for surfaces with a cut-out shape.
function bake(size, texel, { relief = 2, anisotropy = 8 } = {}) {
  const height = new Float32Array(size * size);
  const color = new Uint8Array(size * size * 4);
  const orm = new Uint8Array(size * size * 4);
  const normal = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const t = texel((x + 0.5) / size, (y + 0.5) / size);
    const i = y * size + x;
    height[i] = t.h;
    color.set([toSRGB(t.c[0]), toSRGB(t.c[1]), toSRGB(t.c[2]), t.a === undefined ? 255 : byte(t.a)], i * 4);
    orm.set([byte(t.ao ?? 1), byte(t.rough), byte(t.metal ?? 0), 255], i * 4);
  }
  const at = (x, y) => height[wrap(y, size) * size + wrap(x, size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * relief * size / 64;
    const dy = (at(x, y + 1) - at(x, y - 1)) * relief * size / 64;
    const l = Math.hypot(dx, dy, 1);
    normal.set([byte(0.5 - dx / l * 0.5), byte(0.5 - dy / l * 0.5), byte(0.5 + 0.5 / l), 255], (y * size + x) * 4);
  }
  const make = (data, srgb) => {
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = anisotropy;
    if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  };
  return { map: make(color, true), normalMap: make(normal, false), orm: make(orm, false) };
}

const tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// Value noise with its own period each way: long streaks along v.
function streaks(u, v, nu, nv, seed) {
  const x = u * nu;
  const y = v * nv;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const sx = smooth(x - x0);
  const sy = smooth(y - y0);
  const h = (i, j) => hash(wrap(i, nu), wrap(j, nv), seed);
  return mix(mix(h(x0, y0), h(x0 + 1, y0), sx), mix(h(x0, y0 + 1), h(x0 + 1, y0 + 1), sx), sy);
}

const RECIPES = {
  // Worn courtyard flags: irregular stones, dirt and moss in the joints.
  flagstones: () => bake(1024, (u, v) => {
    const { edge, id } = cells(u, v, 11, 14, 3, 0.5);
    const grain = fbm(u, v, 32, 4, 5);
    const wear = fbm(u, v, 5, 4, 9);
    const stone = step(0.015, 0.1, edge);
    const base = mix(0.15, 0.23, id) * (0.8 + wear * 0.4);
    const warm = hash(Math.floor(id * 97), 1, 4);
    const rock = [base * (1.02 + warm * 0.12), base * (0.98 + warm * 0.04), base * (0.92 - warm * 0.06)];
    const joint = mix(0.06, 0.09, grain);
    const moss = step(0.5, 0.75, wear) * (1 - stone);
    const c = [
      mix(joint + moss * 0.02, rock[0] * (0.75 + grain * 0.5), stone),
      mix(joint + moss * 0.06, rock[1] * (0.75 + grain * 0.5), stone),
      mix(joint + moss * 0.01, rock[2] * (0.75 + grain * 0.5), stone),
    ];
    return {
      h: stone * (0.55 + id * 0.25 + (grain - 0.5) * 0.22) + (1 - stone) * grain * 0.12,
      c,
      rough: mix(0.95, 0.62 + grain * 0.25 - wear * 0.12, stone),
      ao: mix(0.7, 1, stone),
    };
  }, { relief: 1.5, anisotropy: 16 }),

  // Coursed castle masonry: running bond, recessed mortar, weathered faces.
  ashlar: () => bake(512, (u, v) => {
    const rows = 6;
    const cols = 3;
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const shifted = u * cols + (row % 2) * 0.5;
    const col = Math.floor(shifted);
    const fx = shifted - col;
    const id = hash(wrap(col, cols), row, 21);
    const face = Math.min(step(0, 0.035, fx), step(0, 0.035, 1 - fx)) * Math.min(step(0, 0.09, fy), step(0, 0.09, 1 - fy));
    const grain = fbm(u, v, 20, 5, 2);
    const streak = fbm(u, v * 0.25, 9, 3, 8);
    const base = mix(0.2, 0.31, id) * (0.8 + streak * 0.4);
    const c = [
      mix(0.07, base * (0.8 + grain * 0.4), face),
      mix(0.065, base * (0.8 + grain * 0.4) * 0.98, face),
      mix(0.06, base * (0.8 + grain * 0.4) * 0.94, face),
    ];
    return {
      h: face * (0.6 + id * 0.2 + (grain - 0.5) * 0.3),
      c,
      rough: mix(0.97, 0.78 + grain * 0.15, face),
      ao: mix(0.5, 1, face),
    };
  }, { relief: 2.2 }),

  // Plate: near-white so the material colour decides the metal; scuffs and
  // scratches live in the roughness.
  steel: () => bake(512, (u, v) => {
    const cloud = fbm(u, v, 3, 4, 31);
    const fine = fbm(u, v, 48, 3, 33);
    const scratch = step(0.72, 0.8, fbm(u * 0.35, v * 3, 22, 3, 35));
    return {
      h: 0.5 + (fine - 0.5) * 0.06 - scratch * 0.04,
      c: tint([1, 1, 1], 0.82 + cloud * 0.18 - scratch * 0.05),
      rough: 0.26 + cloud * 0.32 + scratch * 0.22 + (fine - 0.5) * 0.1,
      metal: 1,
    };
  }, { relief: 0.6 }),

  // Riveted mail: rows of small overlapping rings.
  mail: () => bake(256, (u, v) => {
    const n = 16;
    const row = Math.floor(v * n);
    const x = wrap(u * n + (row % 2) * 0.5, 1) - 0.5;
    const y = v * n - row - 0.5;
    const ring = Math.abs(Math.hypot(x, y * 1.1) - 0.36);
    const wire = 1 - step(0.05, 0.16, ring);
    return {
      h: wire,
      c: tint([1, 1, 1], 0.25 + wire * 0.75),
      rough: mix(0.85, 0.42, wire),
      metal: mix(0.4, 1, wire),
      ao: mix(0.45, 1, wire),
    };
  }, { relief: 1.6 }),

  // Plain-woven cloth with uneven dye and grime.
  cloth: () => bake(256, (u, v) => {
    const n = 40;
    const warp = Math.sin(u * n * Math.PI * 2);
    const weft = Math.sin(v * n * Math.PI * 2);
    const over = Math.sin((u + v) * n * Math.PI) > 0 ? warp : weft;
    const grime = fbm(u, v, 4, 4, 41);
    return {
      h: 0.5 + over * 0.25 + (fbm(u, v, 12, 3, 43) - 0.5) * 0.4,
      c: tint([1, 1, 1], 0.68 + grime * 0.32 + over * 0.04),
      rough: 0.9,
    };
  }, { relief: 1.1 }),

  // Sawn planks running along v.
  wood: () => bake(512, (u, v) => {
    const planks = 4;
    const p = Math.floor(u * planks);
    const fx = u * planks - p;
    const id = hash(p, 0, 51);
    const grain = fbm(u * 6 + id * 3, v * 0.5, 16, 5, 53 + p);
    const rings = 0.5 + 0.5 * Math.sin(grain * 40);
    const gap = Math.min(step(0, 0.05, fx), step(0, 0.05, 1 - fx));
    const tone = mix(0.1, 0.19, id) * (0.75 + rings * 0.4);
    return {
      h: gap * (0.6 + rings * 0.18),
      c: [mix(0.02, tone * 1.35, gap), mix(0.015, tone * 0.92, gap), mix(0.01, tone * 0.55, gap)],
      rough: mix(0.95, 0.7 + rings * 0.15, gap),
      ao: mix(0.5, 1, gap),
    };
  }, { relief: 1.8 }),

  // Tooled leather: fine pebbled grain.
  leather: () => bake(256, (u, v) => {
    const { edge } = cells(u, v, 28, 28, 61, 0.9);
    const bump = step(0, 0.25, edge);
    const worn = fbm(u, v, 4, 4, 63);
    return {
      h: bump * 0.6 + worn * 0.2,
      c: tint([1, 1, 1], 0.6 + bump * 0.25 + worn * 0.15),
      rough: 0.55 + (1 - bump) * 0.25 + worn * 0.1,
    };
  }, { relief: 1.2 }),

  // Skin: faint mottling and pores. Near-white: the material colour is the tone.
  skin: () => bake(256, (u, v) => {
    const blotch = fbm(u, v, 5, 4, 71);
    const pore = fbm(u, v, 64, 2, 73);
    return {
      h: 0.5 + (pore - 0.5) * 0.3,
      c: [0.86 + blotch * 0.14, 0.8 + blotch * 0.2, 0.77 + blotch * 0.23],
      rough: 0.5 + pore * 0.14 + blotch * 0.1,
    };
  }, { relief: 0.5 }),

  // Pelt: clumped strands lying along v.
  fur: () => bake(256, (u, v) => {
    const clump = cells(u, v, 44, 5, 83, 1);
    const strand = cells(u, v, 90, 9, 85, 1);
    const tuft = step(0, 0.5, clump.edge) * 0.6 + step(0, 0.4, strand.edge) * 0.4;
    const tone = 0.42 + clump.id * 0.36 + strand.id * 0.22;
    return {
      h: tuft * (0.5 + clump.id * 0.5),
      c: tint([1, 0.96, 0.9], tone * (0.55 + tuft * 0.45)),
      rough: 0.95,
      ao: 0.55 + tuft * 0.45,
    };
  }, { relief: 2.6 }),

  // Hair, a beard, a horsehair crest: locks of fine strands running along v.
  // Near-white: the material colour is the hair's.
  hair: () => bake(256, (u, v) => {
    const lock = streaks(u, v, 12, 2, 101);
    const strand = streaks(u + lock * 0.015, v, 96, 3, 103);
    const wisp = streaks(u, v, 200, 5, 105);
    const lie = strand * 0.6 + wisp * 0.25 + lock * 0.15;
    return {
      h: lie,
      c: tint([1, 0.97, 0.93], 0.3 + strand * 0.45 + lock * 0.2 + (wisp > 0.86 ? 0.35 : 0)),
      rough: 0.42 + (1 - strand) * 0.35,
      ao: 0.5 + lie * 0.5,
    };
  }, { relief: 2.6 }),

  // A feather, quill at v = 0 and tip at v = 1: a shaft, and barbs sweeping
  // out and forward from it, parted here and there. Cut out by its alpha.
  feather: () => bake(256, (u, v) => {
    const x = u - 0.5;
    const side = x < 0 ? 0 : 1;
    const ax = Math.abs(x);
    const grown = Math.min(1, v / 0.14);
    const vane = 0.47 * Math.sin(Math.PI * Math.min(1, v * 0.93 + 0.07) ** 0.55) * grown ** 0.7;
    const along = v - ax * 0.75;
    const barb = 0.5 + 0.5 * Math.sin(along * 52 * Math.PI * 2);
    const group = Math.floor(along * 11 + side * 0.5);
    const parted = hash(group, side, 111) > 0.66 && along * 11 + side * 0.5 - group < 0.16 + hash(group, side, 113) * 0.1
      && ax > vane * (0.3 + hash(group, side, 115) * 0.5);
    const shaft = ax < 0.022 * (1.25 - v) && v < 0.97;
    const inside = ax < vane * (0.93 + 0.07 * barb) && !parted;
    const tone = 0.38 + barb * 0.42 - (ax / Math.max(vane, 0.01)) * 0.16 + streaks(u, v, 6, 4, 117) * 0.22;
    return {
      h: shaft ? 1 : barb * 0.5,
      c: shaft ? [0.8, 0.76, 0.66] : tint([1, 1, 1], tone),
      rough: shaft ? 0.4 : 0.62,
      a: shaft || inside ? 1 : 0,
    };
  }, { relief: 1.6 }),

  // Lacquered lamellar: rows of small black plates, each row laced in red and
  // overlapping the one below. Painted in its own colours.
  lamellar: () => bake(256, (u, v) => {
    const rows = 5;
    const cols = 8;
    const row = Math.floor(v * rows);
    const fy = v * rows - row;
    const fx = wrap(u * cols + (row % 2) * 0.5, 1);
    const plate = Math.min(step(0, 0.14, fx), step(0, 0.14, 1 - fx));
    const lace = fy > 0.7 && fy < 0.84 && Math.abs(fx - 0.5) < 0.24 ? 1 : 0;
    const sheen = fbm(u, v, 24, 3, 91);
    const lacquer = 0.022 + sheen * 0.03;
    return {
      h: plate * (1 - fy * 0.75) + lace * 0.2,
      c: lace ? [0.3, 0.025, 0.03] : tint([1, 0.96, 0.98], mix(0.008, lacquer, plate)),
      rough: lace ? 0.9 : 0.34 + sheen * 0.22,
      metal: lace ? 0 : 0.12,
      ao: mix(0.4, 1, plate) * (0.5 + (1 - fy) * 0.5),
    };
  }, { relief: 1.8 }),
};

const cache = new Map();

// The three maps of a named surface; built once and shared.
export function surface(name) {
  if (!cache.has(name)) cache.set(name, RECIPES[name]());
  return cache.get(name);
}

export function disposeSurfaces() {
  for (const maps of cache.values()) for (const texture of Object.values(maps)) texture.dispose();
  cache.clear();
}

// A physically based material over a named surface. `repeat` scales the
// texture; `maps` may override any map (an emblem over cloth, say).
export function material(name, { color = 0xffffff, repeat = 1, roughness = 1, metalness = 1, normalScale = 1, ...rest } = {}) {
  const maps = surface(name);
  const scaled = (texture) => {
    if (repeat === 1) return texture;
    const copy = texture.clone();
    copy.repeat.set(...(Array.isArray(repeat) ? repeat : [repeat, repeat]));
    copy.needsUpdate = true;
    return copy;
  };
  return new THREE.MeshStandardMaterial({
    color,
    map: scaled(maps.map),
    normalMap: scaled(maps.normalMap),
    roughnessMap: scaled(maps.orm),
    metalnessMap: scaled(maps.orm),
    aoMap: scaled(maps.orm),
    roughness,
    metalness,
    normalScale: new THREE.Vector2(normalScale, normalScale),
    ...rest,
  });
}

// --- Painted textures -------------------------------------------------------

export function canvasTexture(width, height, draw, srgb = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new THREE.CanvasTexture(canvas);
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// Dusk sky: the sun just down on the left, cloud undersides still lit.
export function duskSky() {
  return canvasTexture(1024, 512, (ctx, w, h) => {
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w;
      const up = 1 - y / h; // 0 at the horizon, 1 overhead
      const sun = Math.exp(-(((u - 0.3) / 0.28) ** 2)) * Math.exp(-up * 3.2);
      const low = Math.exp(-up * 4.5);
      let r = mix(0.035, 0.26, low) + sun * 1.1;
      let g = mix(0.05, 0.2, low) + sun * 0.42;
      let b = mix(0.13, 0.3, low) + sun * 0.12;
      const cloud = step(0.5, 0.72, fbm(u * 2, up * 1.2 + 0.1, 5, 6, 71)) * step(0.02, 0.2, up);
      const lit = Math.exp(-(((u - 0.3) / 0.45) ** 2)) * Math.exp(-up * 2.2);
      r = mix(r, 0.09 + lit * 0.95, cloud * 0.85);
      g = mix(g, 0.085 + lit * 0.36, cloud * 0.85);
      b = mix(b, 0.13 + lit * 0.16, cloud * 0.85);
      const star = up > 0.45 && hash(x, y, 73) > 0.9993 ? 0.6 * (1 - cloud) : 0;
      image.data.set([toSRGB(r + star), toSRGB(g + star), toSRGB(b + star), 255], (y * w + x) * 4);
    }
    ctx.putImageData(image, 0, 0);
  });
}

// What the scene is lit and reflected by: the same dusk overhead, warm
// firelight low on both sides, dark ground below.
export function duskEnvironment() {
  const texture = canvasTexture(256, 128, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h / 2);
    sky.addColorStop(0, '#141a33');
    sky.addColorStop(0.7, '#3b3654');
    sky.addColorStop(1, '#a7623c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h / 2);
    ctx.fillStyle = '#17120f';
    ctx.fillRect(0, h / 2, w, h / 2);
    for (const x of [w * 0.2, w * 0.7]) {
      const fire = ctx.createRadialGradient(x, h * 0.5, 0, x, h * 0.5, w * 0.09);
      fire.addColorStop(0, 'rgba(255, 190, 110, 1)');
      fire.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = fire;
      ctx.fillRect(0, 0, w, h);
    }
  });
  texture.mapping = THREE.EquirectangularReflectionMapping;
  return texture;
}

// A soft round falloff: flames, embers, contact shadows.
export function softDot() {
  return canvasTexture(64, 64, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.4, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
}

// A flame tongue: wide at the base, drawn out to a point.
export function flameShape() {
  return canvasTexture(64, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.6, h * 0.55);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w / 2, 2);
    ctx.bezierCurveTo(w * 0.95, h * 0.5, w, h * 0.85, w / 2, h - 2);
    ctx.bezierCurveTo(0, h * 0.85, w * 0.05, h * 0.5, w / 2, 2);
    ctx.fill();
  });
}

// A hanging banner: red field, gold border and device.
export function bannerCloth() {
  return canvasTexture(128, 384, (ctx, w, h) => {
    ctx.fillStyle = '#7a1414';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b8923a';
    ctx.lineWidth = 6;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.fillStyle = '#c9a548';
    ctx.translate(w / 2, h * 0.42);
    // A cross pattée.
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(-5, 0);
      ctx.lineTo(-22, -46);
      ctx.lineTo(22, -46);
      ctx.lineTo(5, 0);
      ctx.fill();
    }
  });
}

// The knight's surcoat: blue with a worn gold cross on the chest. u = 0.75
// is the front of a lathe turned from the far side (see warriorModels.js).
export function surcoatCloth(field, device) {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = device;
    const cx = w * 0.75;
    ctx.fillRect(cx - 9, h * 0.08, 18, h * 0.66);
    ctx.fillRect(cx - 42, h * 0.2, 84, 16);
    // Wear: the dye and the gold rubbed through in patches.
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(8, 10, 22, ${0.05 + hash(i, 1, 81) * 0.14})`;
      ctx.fillRect(hash(i, 2, 81) * w, hash(i, 3, 81) * h, 3 + hash(i, 4, 81) * 22, 2 + hash(i, 5, 81) * 6);
    }
  });
}

// The relief of a painted height field (grey, mid-grey level) as a normal map.
export function reliefOf(canvas, strength = 2) {
  const { width: w, height: h } = canvas;
  const src = canvas.getContext('2d').getImageData(0, 0, w, h).data;
  const out = new Uint8Array(w * h * 4);
  const k = strength / 255;
  // A million pixels a map, at every fight's start: no calls, no allocation.
  for (let row = 0; row < h; row++) {
    // Row 0 of the texture is the bottom of the canvas.
    const line = (h - 1 - row) * w;
    const above = (h - 1 - Math.min(h - 1, row + 1)) * w;
    const below = (h - 1 - Math.max(0, row - 1)) * w;
    for (let x = 0; x < w; x++) {
      const dx = (src[(line + (x + 1) % w) * 4] - src[(line + (x + w - 1) % w) * 4]) * k;
      const dy = (src[(above + x) * 4] - src[(below + x) * 4]) * k;
      const l = 127.5 / Math.sqrt(dx * dx + dy * dy + 1);
      const o = (row * w + x) * 4;
      out[o] = 128 - dx * l;
      out[o + 1] = 128 - dy * l;
      out[o + 2] = 128 + l;
      out[o + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// A colour map and its relief painted together. draw(colour, height, w, h)
// paints both canvases; on the height canvas lighter is higher.
export function paintedPair(width, height, draw, strength = 2) {
  const relief = document.createElement('canvas');
  relief.width = width;
  relief.height = height;
  const g = relief.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#808080';
  g.fillRect(0, 0, width, height);
  const map = canvasTexture(width, height, (ctx, w, h) => draw(ctx, g, w, h));
  map.anisotropy = 8;
  return { map, normalMap: reliefOf(relief, strength) };
}

// A material over a painted colour map, with a named surface's relief under it.
export function painted(map, name, { repeat = 1, roughness = 0.8, metalness = 0, normalScale = 1, ...rest } = {}) {
  const normalMap = surface(name).normalMap.clone();
  normalMap.repeat.set(...(Array.isArray(repeat) ? repeat : [repeat, repeat]));
  normalMap.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map, normalMap, roughness, metalness, normalScale: new THREE.Vector2(normalScale, normalScale), ...rest });
}

// Cowhide or spotted pelt: a ground colour with irregular patches.
export function hide(ground, patch, count = 14, size = 60) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = patch;
    for (let i = 0; i < count; i++) {
      const x = hash(i, 1, 95) * w;
      const y = hash(i, 2, 95) * h;
      ctx.beginPath();
      for (let k = 0; k < 5; k++) {
        ctx.ellipse(x + (hash(i, k, 96) - 0.5) * size, y + (hash(i, k, 97) - 0.5) * size, size * (0.2 + hash(i, k, 98) * 0.3), size * (0.15 + hash(i, k, 99) * 0.25), hash(i, k, 94) * 3, 0, 7);
      }
      ctx.fill();
    }
  });
}

// Shield faces, painted flat: u, v run across the face.
// kind: 'planks' (quartered boards), 'lambda' (bronze with a device),
// 'scutum' (red, winged boss and border).
export function shieldFace(kind, [a, b, c]) {
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w, h);
    if (kind === 'planks') {
      ctx.fillStyle = b;
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.arc(w / 2, h / 2, w, 0, Math.PI / 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.arc(w / 2, h / 2, w, Math.PI, Math.PI * 1.5); ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      for (let i = 1; i < 7; i++) ctx.fillRect(i * w / 7 - 1.5, 0, 3, h);
    } else if (kind === 'lambda') {
      ctx.strokeStyle = b; ctx.lineWidth = 26; ctx.lineJoin = 'miter';
      ctx.beginPath(); ctx.moveTo(w * 0.27, h * 0.78); ctx.lineTo(w * 0.5, h * 0.22); ctx.lineTo(w * 0.73, h * 0.78); ctx.stroke();
      ctx.strokeStyle = c; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.455, 0, 7); ctx.stroke();
    } else {
      ctx.strokeStyle = b; ctx.lineWidth = 10;
      ctx.strokeRect(16, 12, w - 32, h - 24);
      ctx.lineWidth = 5;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.quadraticCurveTo(w / 2 + s * 70, h / 2 - 50, w / 2 + s * 86, h / 2 - 96); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.quadraticCurveTo(w / 2 + s * 70, h / 2 + 50, w / 2 + s * 86, h / 2 + 96); ctx.stroke();
      }
    }
    // Battle wear: cuts and rubbed patches.
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = `rgba(10, 6, 4, ${0.08 + hash(i, 1, 87) * 0.2})`;
      ctx.fillRect(hash(i, 2, 87) * w, hash(i, 3, 87) * h, 2 + hash(i, 4, 87) * 26, 1.5 + hash(i, 5, 87) * 4);
    }
  });
}

// Slashed cloth: dark stuff cut in long slits over a bright lining.
export function slashed(cloth, lining) {
  return canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = cloth;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = lining;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.ellipse((i + 0.5) * w / 8, h / 2, 3.2, h * 0.36, 0, 0, 7);
      ctx.fill();
    }
  });
}
