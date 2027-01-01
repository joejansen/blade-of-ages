import { canvasTexture, hash, paintedPair } from '../surfaces3d.js';
import { FORMS } from './forms.js';

// Skin painted for the body forms: a face for the skull, a chest for the
// trunk, a sleeve of skin for a limb. Each is a colour map and a relief
// painted together, so a scar is pale and raised, a wrinkle dark and cut in.
//
// Faces are laid out in the head's own units: z across the face (positive
// toward the viewer), y up from the base of the neck, as in forms.js.

const TAU = Math.PI * 2;

// Half the width of a form at a height.
function halfAt(rings, y) {
  let i = 0;
  while (i < rings.length - 2 && rings[i + 1][0] < y) i++;
  const a = rings[i];
  const b = rings[i + 1];
  const t = Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])));
  return a[3] + (b[3] - a[3]) * t;
}

// Soft marks: everything drawn inside `draw` is blurred by `blur` pixels.
// A wide blur keeps only the shadow (the shape itself is drawn off the
// canvas), or every soft shading would have a hard edge in it.
const AWAY = 8192;
function soft(ctx, color, blur, draw) {
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  if (blur >= 4) {
    ctx.shadowOffsetX = AWAY;
    ctx.translate(-AWAY, 0);
  }
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  draw();
  ctx.restore();
}

// Uneven colour: blotches of warmer, darker and paler skin.
function mottle(ctx, w, h, count, seed) {
  const tones = ['120, 40, 30', '60, 25, 15', '255, 225, 195', '150, 80, 40'];
  for (let i = 0; i < count; i++) {
    const r = 5 + hash(i, 3, seed) * 24;
    ctx.fillStyle = `rgba(${tones[i % 4]}, ${0.025 + hash(i, 4, seed) * 0.05})`;
    ctx.beginPath();
    ctx.ellipse(hash(i, 1, seed) * w, hash(i, 2, seed) * h, r, r * (0.5 + hash(i, 5, seed)), hash(i, 6, seed) * 3, 0, TAU);
    ctx.fill();
  }
}

// Pores: fine dark pits.
function pores(ctx, g, w, h, count, seed, x0 = 0, x1 = 1) {
  ctx.fillStyle = 'rgba(50, 18, 10, 0.1)';
  g.fillStyle = 'rgba(70, 70, 70, 0.5)';
  for (let i = 0; i < count; i++) {
    const x = (x0 + hash(i, 1, seed) * (x1 - x0)) * w;
    const y = hash(i, 2, seed) * h;
    ctx.fillRect(x, y, 1.4, 1.4);
    g.fillRect(x, y, 1.6, 1.6);
  }
}

// A healed cut from a to b (pixels): pale and raised down the middle, red
// and puckered at its edges, cross-hatched where it was sewn.
function scar(ctx, g, a, b, { width = 1, stitched = false, fresh = false, seed = 1, pale = 'rgba(244, 212, 198, 0.85)' } = {}) {
  const mx = (a[0] + b[0]) / 2 + (hash(seed, 1, 301) - 0.5) * 14;
  const my = (a[1] + b[1]) / 2 + (hash(seed, 2, 301) - 0.5) * 14;
  const line = (c) => { c.moveTo(a[0], a[1]); c.quadraticCurveTo(mx, my, b[0], b[1]); c.stroke(); };
  soft(ctx, 'rgba(120, 30, 28, 0.5)', 3, () => { ctx.lineWidth = width * 5; line(ctx); });
  soft(ctx, fresh ? 'rgba(96, 8, 8, 0.95)' : pale, 0.6, () => { ctx.lineWidth = width * (fresh ? 2.6 : 2); line(ctx); });
  soft(g, 'rgba(70, 70, 70, 0.8)', 1, () => { g.lineWidth = width * 5.5; line(g); });
  soft(g, fresh ? 'rgba(40, 40, 40, 1)' : 'rgba(235, 235, 235, 1)', 0.5, () => { g.lineWidth = width * 2.2; line(g); });
  if (stitched) {
    const n = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
    const nx = -(b[1] - a[1]);
    const ny = b[0] - a[0];
    const l = Math.hypot(nx, ny) || 1;
    for (const c of [ctx, g]) {
      c.save();
      c.strokeStyle = c === ctx ? pale : 'rgba(215, 215, 215, 1)';
      c.lineWidth = 1.3;
      c.beginPath();
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const x = (1 - t) ** 2 * a[0] + 2 * t * (1 - t) * mx + t * t * b[0];
        const y = (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * my + t * t * b[1];
        c.moveTo(x - nx / l * 4.5 * width, y - ny / l * 4.5 * width);
        c.lineTo(x + nx / l * 4.5 * width, y + ny / l * 4.5 * width);
      }
      c.stroke();
      c.restore();
    }
  }
}

// Healed skin is paler than the skin round it, not white: on dark skin a
// scar is a lighter brown.
function healed(tone) {
  const n = parseInt(tone.slice(1), 16);
  const lift = v => Math.round(v + (250 - v) * 0.42);
  return `rgba(${lift(n >> 16)}, ${lift((n >> 8) & 255)}, ${lift(n & 255)}, 0.85)`;
}

// Many short hairs. at(i) returns [x, y, angle, length] or null.
function hairs(ctx, g, color, count, at, { width = 1.1, alpha = 0.8, raise = 0.5 } = {}) {
  for (const [c, style, lw] of [[ctx, color, width], [g, `rgba(200, 200, 200, ${raise})`, width + 0.4]]) {
    c.save();
    c.strokeStyle = style;
    c.globalAlpha = c === ctx ? alpha : 1;
    c.lineWidth = lw;
    c.lineCap = 'round';
    c.beginPath();
    for (let i = 0; i < count; i++) {
      const hair = at(i);
      if (!hair) continue;
      const [x, y, angle, length] = hair;
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(angle) * length, y + Math.sin(angle) * length);
    }
    c.stroke();
    c.restore();
  }
}

// A face for the head form.
//   hair: colour of brows, stubble and scalp.   stubble: 0..1.
//   beard: 0..1, dark under a beard form.        brows: thickness, 1 ordinary.
//   age: 0..1 lines.  gaunt: 0..1 hollows.       sunburn: 0..1.
//   scars: [{ from: [z, y], to: [z, y], width, stitched, fresh }].
//   bruise: [z, y, radius].  blood: [z, y, length] a trickle from a cut.
//   paint: { color, from: [z, y], to: [z, y], width } a stripe of war paint.
export function portrait(tone, {
  hair = '#1a1310', stubble = 0, beard = 0, brows = 1, age = 0.5, gaunt = 0.3, sunburn = 0.3,
  scars = [], bruise = null, blood = null, paint = null, cropped = 0.4, seed = 1,
} = {}) {
  return paintedPair(1024, 512, (c, g, w, h) => {
    const U = (z, y) => Math.sign(z) * Math.asin(Math.min(1, (Math.abs(z) / halfAt(FORMS.skull, y)) ** 1.075)) / TAU;
    const X = (z, y) => (0.75 - U(z, y)) * w;
    const Y = y => (1 - (y - 4.4) / 17.1) * h;
    const P = (z, y) => [X(z, y), Y(y)];
    const oval = (ctx, z, y, rx, ry, turn = 0) => { const [x, py] = P(z, y); ctx.moveTo(x + rx, py); ctx.ellipse(x, py, rx, ry, turn, 0, TAU); };
    const both = draw => { draw(1); draw(-1); };

    c.fillStyle = tone;
    c.fillRect(0, 0, w, h);

    // Broad colour: a paler brow, blood in the cheeks, nose and ears, shadow
    // under the jaw, cropped hair over the scalp.
    soft(c, 'rgba(255, 236, 205, 0.12)', 30, () => { oval(c, 0, 17.8, 150, 40); c.fill(); });
    soft(c, `rgba(165, 36, 28, ${0.14 + sunburn * 0.16})`, 26, () => {
      both(s => oval(c, s * 3.5, 11.5, 50, 36));
      oval(c, 0, 11.6, 24, 44);
      both(s => oval(c, s * 6, 12.5, 26, 40));
      c.fill();
    });
    soft(c, 'rgba(30, 12, 8, 0.5)', 24, () => { c.rect(0, Y(5.3), w, h); c.fill(); });
    if (cropped) {
      soft(c, hair, 22, () => {
        c.globalAlpha = cropped;
        c.rect(0, 0, w, Y(19.6));
        c.rect(w * 0.04, 0, w * 0.42, Y(11));
        c.fill();
      });
    }
    if (beard) soft(c, hair, 18, () => { c.globalAlpha = beard * 0.9; oval(c, 0, 6.2, 235, 92); c.fill(); });
    else if (stubble) soft(c, hair, 34, () => { c.globalAlpha = stubble * 0.3; oval(c, 0, 6.8, 210, 78); c.fill(); });

    mottle(c, w, h, 520, 200 + seed);
    pores(c, g, w, h, 9000, 210 + seed, 0.52, 0.98);

    // The planes of the face: what the brow, cheekbone, nose and lip shade.
    soft(c, 'rgba(26, 9, 7, 0.6)', 12, () => { both(s => oval(c, s * 2.7, 13.75, 35, 18)); c.fill(); });
    soft(c, `rgba(40, 14, 8, ${0.22 + gaunt * 0.3})`, 18, () => {
      both(s => oval(c, s * 4.3, 9.5, 24, 44, s * 0.25));
      both(s => oval(c, s * 5.6, 16.4, 20, 34));
      c.fill();
    });
    soft(c, 'rgba(36, 12, 8, 0.42)', 5, () => {
      c.lineWidth = 5;
      both((s) => { c.moveTo(...P(s * 0.85, 13.5)); c.quadraticCurveTo(...P(s * 0.9, 12), ...P(s * 1.5, 10.75)); });
      c.moveTo(...P(-0.9, 10.25)); c.lineTo(...P(0.9, 10.25));
      c.stroke();
    });
    soft(c, 'rgba(30, 10, 8, 0.5)', 6, () => { oval(c, 0, 7.35, 30, 6); both(s => oval(c, s * 0.55, 10.4, 6, 4)); c.fill(); });
    soft(c, 'rgba(255, 236, 214, 0.2)', 9, () => {
      c.lineWidth = 8;
      c.moveTo(...P(0, 13.6)); c.lineTo(...P(0, 11.3)); c.stroke();
      both(s => oval(c, s * 3.9, 12.4, 30, 9, s * -0.2));
      both(s => oval(c, s * 2.4, 15.7, 40, 6));
      oval(c, 0, 5.9, 22, 10);
      c.fill();
    });

    // Lines: across the forehead, between the brows, from nose to mouth, at
    // the corners of the eyes, under them.
    const crease = (alpha, width, draw) => {
      soft(c, `rgba(44, 16, 10, ${alpha})`, 1.5, () => { c.lineWidth = width; draw(c); c.stroke(); });
      soft(g, 'rgba(60, 60, 60, 0.9)', 1, () => { g.lineWidth = width + 0.6; draw(g); g.stroke(); });
    };
    crease(0.2 + age * 0.4, 2.6, (k) => { both((s) => { k.moveTo(...P(s * 1.55, 10.9)); k.quadraticCurveTo(...P(s * 2.7, 9.5), ...P(s * 2.55, 8.1)); }); });
    crease(0.12 + age * 0.45, 1.6, (k) => {
      for (let i = 0; i < 3; i++) {
        const y = 16.5 + i * 0.85;
        k.moveTo(...P(-3.7 + i * 0.4, y - 0.1));
        k.bezierCurveTo(...P(-1.4, y + 0.22), ...P(1.4, y - 0.16 + hash(i, 1, seed) * 0.3), ...P(3.7 - i * 0.4, y - 0.1));
      }
      both((s) => { k.moveTo(...P(s * 0.5, 15)); k.lineTo(...P(s * 0.62, 16.1)); });
    });
    crease(0.1 + age * 0.4, 1.3, (k) => {
      both((s) => {
        for (let i = -1; i <= 1; i++) { k.moveTo(...P(s * 3.75, 13.8 + i * 0.15)); k.lineTo(...P(s * 4.55, 13.85 + i * 0.5)); }
        k.moveTo(...P(s * 1.7, 13.15)); k.quadraticCurveTo(...P(s * 2.7, 12.75), ...P(s * 3.6, 13.2));
      });
    });

    // Lips, and the line between them.
    soft(c, 'rgba(124, 46, 42, 0.55)', 2, () => {
      c.moveTo(...P(-2.05, 8.55));
      c.bezierCurveTo(...P(-1, 9.05), ...P(-0.45, 9.3), ...P(0, 9.05));
      c.bezierCurveTo(...P(0.45, 9.3), ...P(1, 9.05), ...P(2.05, 8.55));
      c.bezierCurveTo(...P(1, 7.55), ...P(-1, 7.55), ...P(-2.05, 8.55));
      c.fill();
    });
    crease(0.95, 2.6, (k) => { k.moveTo(...P(-2.2, 8.46)); k.quadraticCurveTo(...P(0, 8.68), ...P(2.2, 8.46)); });
    hairs(c, g, 'rgba(60, 14, 12, 1)', 26, (i) => {
      const z = (hash(i, 1, 220 + seed) - 0.5) * 3.4;
      const y = 7.9 + hash(i, 2, 220 + seed) * 1.1;
      return [X(z, y), Y(y), Math.PI / 2 + (hash(i, 3, 220) - 0.5) * 0.5, 4 + hash(i, 4, 220) * 4];
    }, { alpha: 0.3, raise: 0 });

    // The rims of the eyes: the eyeball stands in the socket behind them.
    soft(c, 'rgba(22, 8, 6, 0.8)', 2, () => { c.lineWidth = 4; both(s => oval(c, s * 2.7, 13.8, 25, 13)); c.stroke(); });

    // Brows, a hair at a time.
    both((s) => {
      hairs(c, g, hair, Math.round(150 * brows), (i) => {
        const t = hash(i, 1, 230 + seed + s);
        const z = s * (0.75 + t * 3.55);
        const y = 15.25 + 0.42 * Math.sin(Math.PI * t ** 0.8) - 0.32 * t + (hash(i, 2, 230 + s) - 0.5) * 0.5 * brows * (1 - t * 0.5);
        const out = s > 0 ? Math.PI : 0;
        const tilt = (0.55 - t * 0.9) * (s > 0 ? 1 : -1);
        return [X(z, y), Y(y), out + tilt + (hash(i, 3, 230) - 0.5) * 0.4, 9 + hash(i, 4, 230) * 9];
      }, { width: 1.5, alpha: 0.85 });
    });

    // Stubble: every bristle on the jaw, chin, lip and throat.
    if (stubble) {
      hairs(c, g, hair, Math.round(15000 * stubble), (i) => {
        const z = (hash(i, 1, 240 + seed) - 0.5) * 12.4;
        const y = 4.5 + hash(i, 2, 240 + seed) * 6.4;
        const az = Math.abs(z);
        if (az < 2.1 && y > 7.7 && y < 9.25) return null;
        const onLip = y > 9.25 && y < 10.15 && az < 2.5;
        const onJaw = y < 8 || az > 2.3 + (y - 8) * 0.55;
        if (!onLip && !onJaw) return null;
        if (y > 8 && !onLip && hash(i, 5, 240) > 1 - (y - 8) / 3.4) return null;
        if (az > halfAt(FORMS.skull, y) * 0.995) return null;
        return [X(z, y), Y(y), Math.PI / 2 + (hash(i, 3, 240) - 0.5) * 1.3 - Math.sign(z) * 0.25, 1.6 + hash(i, 4, 240) * 2.6];
      }, { width: 1, alpha: 0.78, raise: 0.35 });
    }

    if (paint) {
      soft(c, paint.color, 1.5, () => { c.globalAlpha = 0.82; c.lineWidth = (paint.width ?? 1) * 30; c.lineCap = 'butt'; c.moveTo(...P(...paint.from)); c.lineTo(...P(...paint.to)); c.stroke(); });
    }
    scars.forEach((s, i) => scar(c, g, P(...s.from), P(...s.to), { ...s, seed: seed * 7 + i, pale: healed(tone) }));
    if (bruise) {
      const [x, y] = P(bruise[0], bruise[1]);
      const r = bruise[2] * 28;
      const fill = c.createRadialGradient(x, y, 0, x, y, r);
      fill.addColorStop(0, 'rgba(62, 18, 58, 0.6)');
      fill.addColorStop(0.6, 'rgba(70, 30, 70, 0.32)');
      fill.addColorStop(0.85, 'rgba(120, 108, 40, 0.16)');
      fill.addColorStop(1, 'rgba(120, 108, 40, 0)');
      c.fillStyle = fill;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    if (blood) {
      const [z, y, length] = blood;
      soft(c, 'rgba(84, 6, 6, 0.92)', 1, () => {
        c.lineWidth = 3.2;
        c.moveTo(...P(z, y));
        c.bezierCurveTo(...P(z + 0.15, y - length * 0.3), ...P(z - 0.2, y - length * 0.6), ...P(z + 0.05, y - length));
        c.stroke();
        oval(c, z + 0.05, y - length, 3, 4.5);
        c.fill();
      });
    }
  }, 2.2);
}

// Bare skin for the trunk form: chest and belly at u = 0.75, spine at 0.25.
//   hair: chest hair colour, or null.   scars: how many old cuts.
//   marks: rows of raised scarification across the chest.
export function torso(tone, { hair = null, scars = 5, marks = 0, seed = 1 } = {}) {
  return paintedPair(1024, 1024, (c, g, w, h) => {
    const X = u => u * w;
    const Y = v => (1 - v) * h;
    c.fillStyle = tone;
    c.fillRect(0, 0, w, h);
    mottle(c, w, h, 700, 250 + seed);
    const dark = 'rgba(30, 10, 6, 0.7)';
    const lit = 'rgba(255, 228, 205, 0.24)';
    // Lit masses first: chest, the columns of the belly, shoulder blades.
    soft(c, lit, 32, () => {
      for (const s of [-1, 1]) {
        c.ellipse(X(0.75 + s * 0.075), Y(0.7), 60, 44, 0, 0, TAU);
        for (let i = 0; i < 3; i++) { c.moveTo(X(0.75 + s * 0.035) + 22, Y(0.53 - i * 0.085)); c.ellipse(X(0.75 + s * 0.035), Y(0.53 - i * 0.085), 22, 24, 0, 0, TAU); }
        c.moveTo(X(0.25 + s * 0.085) + 52, Y(0.72));
        c.ellipse(X(0.25 + s * 0.085), Y(0.72), 52, 60, 0, 0, TAU);
      }
      c.fill();
    });
    const groove = (k) => {
      for (const s of [-1, 1]) {
        // Under each side of the chest, the collar bones, the ribs' edge.
        k.moveTo(X(0.75 + s * 0.006), Y(0.625)); k.quadraticCurveTo(X(0.75 + s * 0.09), Y(0.58), X(0.75 + s * 0.165), Y(0.66));
        k.moveTo(X(0.75 + s * 0.02), Y(0.835)); k.lineTo(X(0.75 + s * 0.16), Y(0.86));
        k.moveTo(X(0.75 + s * 0.075), Y(0.57)); k.quadraticCurveTo(X(0.75 + s * 0.095), Y(0.4), X(0.75 + s * 0.07), Y(0.27));
        // Ribs, and the saw-edged muscle under the arm.
        for (let i = 0; i < 4; i++) { k.moveTo(X(0.75 + s * 0.122), Y(0.56 - i * 0.045)); k.lineTo(X(0.75 + s * 0.178), Y(0.585 - i * 0.045)); }
        // Shoulder blades.
        k.moveTo(X(0.25 + s * 0.03), Y(0.8)); k.quadraticCurveTo(X(0.25 + s * 0.13), Y(0.74), X(0.25 + s * 0.1), Y(0.6));
        // The hip's crease.
        k.moveTo(X(0.75 + s * 0.16), Y(0.27)); k.quadraticCurveTo(X(0.75 + s * 0.08), Y(0.19), X(0.75 + s * 0.02), Y(0.13));
      }
      // Breastbone, midline, the bands across the belly, the spine.
      k.moveTo(X(0.75), Y(0.8)); k.lineTo(X(0.75), Y(0.24));
      for (let i = 0; i < 3; i++) { k.moveTo(X(0.685), Y(0.49 - i * 0.085)); k.lineTo(X(0.815), Y(0.49 - i * 0.085)); }
      k.moveTo(X(0.25), Y(0.86)); k.lineTo(X(0.25), Y(0.2));
      k.stroke();
    };
    soft(c, dark, 13, () => { c.lineWidth = 7; groove(c); });
    soft(g, 'rgba(40, 40, 40, 0.55)', 14, () => { g.lineWidth = 12; groove(g); });
    soft(c, 'rgba(20, 6, 4, 0.8)', 5, () => { c.ellipse(X(0.75), Y(0.275), 6, 9, 0, 0, TAU); c.fill(); });
    soft(c, 'rgba(92, 36, 28, 0.7)', 3, () => { for (const s of [-1, 1]) { c.moveTo(X(0.75 + s * 0.088) + 9, Y(0.665)); c.ellipse(X(0.75 + s * 0.088), Y(0.665), 9, 8, 0, 0, TAU); } c.fill(); });
    pores(c, g, w, h, 16000, 260 + seed);
    if (hair) {
      hairs(c, g, hair, 5200, (i) => {
        const a = hash(i, 1, 270 + seed);
        const b = hash(i, 2, 270 + seed);
        // The chest, thinning outward, and a line down the belly.
        const belly = i % 4 === 0;
        const u = belly ? 0.75 + (a - 0.5) * 0.05 : 0.75 + (a - 0.5) * 0.3 * (0.4 + b);
        const v = belly ? 0.2 + b * 0.4 : 0.6 + b * 0.19;
        return [X(u), Y(v), hash(i, 3, 270) * TAU, 5 + hash(i, 4, 270) * 8];
      }, { width: 1.2, alpha: 0.6, raise: 0.25 });
    }
    // Ritual scars: rows of raised beads.
    for (let r = 0; r < marks; r++) {
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) {
        const x = X(0.75 + s * (0.03 + i * 0.013));
        const y = Y(0.74 - r * 0.03 - i * 0.004);
        c.fillStyle = 'rgba(30, 12, 8, 0.5)';
        c.beginPath(); c.arc(x, y + 1.5, 4.6, 0, TAU); c.fill();
        c.fillStyle = 'rgba(255, 220, 200, 0.26)';
        c.beginPath(); c.arc(x, y - 0.5, 3.4, 0, TAU); c.fill();
        g.fillStyle = 'rgba(240, 240, 240, 0.95)';
        g.beginPath(); g.arc(x, y, 4, 0, TAU); g.fill();
      }
    }
    // Old wounds: mostly across the front, where they were taken.
    for (let i = 0; i < scars; i++) {
      const u = (i % 3 === 2 ? 0.25 : 0.75) + (hash(i, 1, 280 + seed) - 0.5) * 0.3;
      const v = 0.25 + hash(i, 2, 280 + seed) * 0.55;
      const angle = hash(i, 3, 280 + seed) * Math.PI;
      const length = 30 + hash(i, 4, 280 + seed) * 90;
      scar(c, g, [X(u) - Math.cos(angle) * length / 2, Y(v) - Math.sin(angle) * length / 2], [X(u) + Math.cos(angle) * length / 2, Y(v) + Math.sin(angle) * length / 2],
        { width: 1 + hash(i, 5, 280) * 1.2, stitched: i % 2 === 0, seed: seed * 11 + i, pale: healed(tone) });
    }
  }, 2.4);
}

// Skin for a limb form, a hand or a foot: hair lying down its length, veins,
// and old cuts.
export function limb(tone, { hair = '#2a1c14', hairy = 0.5, scars = 3, seed = 1 } = {}) {
  return paintedPair(512, 512, (c, g, w, h) => {
    c.fillStyle = tone;
    c.fillRect(0, 0, w, h);
    mottle(c, w, h, 260, 300 + seed);
    pores(c, g, w, h, 6000, 310 + seed);
    // Veins, faint and blue under the skin.
    soft(c, 'rgba(40, 60, 90, 0.16)', 3, () => {
      c.lineWidth = 3;
      for (let i = 0; i < 4; i++) {
        const x = hash(i, 1, 320 + seed) * w;
        c.moveTo(x, h * 0.95);
        c.bezierCurveTo(x + 30, h * 0.7, x - 24, h * 0.45, x + (hash(i, 2, 320) - 0.5) * 60, h * 0.1);
      }
      c.stroke();
    });
    if (hairy) {
      hairs(c, g, hair, Math.round(3600 * hairy), i => [hash(i, 1, 330 + seed) * w, hash(i, 2, 330 + seed) * h, Math.PI / 2 + (hash(i, 3, 330) - 0.5) * 0.9, 4 + hash(i, 4, 330) * 7],
        { width: 1, alpha: 0.42, raise: 0.2 });
    }
    for (let i = 0; i < scars; i++) {
      const x = hash(i, 1, 340 + seed) * w;
      const y = (0.15 + hash(i, 2, 340 + seed) * 0.7) * h;
      const angle = hash(i, 3, 340 + seed) * Math.PI;
      const length = 18 + hash(i, 4, 340 + seed) * 50;
      scar(c, g, [x - Math.cos(angle) * length, y - Math.sin(angle) * length], [x + Math.cos(angle) * length, y + Math.sin(angle) * length],
        { width: 1 + hash(i, 5, 340) * 0.8, stitched: i % 2 === 1, seed: seed * 13 + i, pale: healed(tone) });
    }
  }, 1.8);
}

// Painting a skin takes longer than anything else in building a fighter, so
// the last few are kept: a rematch, or two of the same warrior, paints nothing.
const PAINT = { portrait, torso, limb };
const KEPT = 12;
const kept = new Map();

// The maps of a painted skin: kind is 'portrait', 'torso' or 'limb'.
export function skinMaps(kind, tone, look = {}) {
  const key = `${kind} ${tone} ${JSON.stringify(look)}`;
  const maps = kept.get(key) ?? PAINT[kind](tone, look);
  kept.delete(key);
  kept.set(key, maps);
  if (kept.size > KEPT) {
    const [oldest, old] = kept.entries().next().value;
    for (const texture of Object.values(old)) texture.dispose();
    kept.delete(oldest);
  }
  return maps;
}

// An eye for a sphere: the iris looks out along +x (u = 0.5).
export function eyeball(iris = '#3a2a1c') {
  return canvasTexture(128, 64, (ctx, w, h) => {
    ctx.fillStyle = '#b9b1a4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(150, 40, 36, 0.4)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    for (let i = 0; i < 12; i++) {
      const a = hash(i, 1, 350) * TAU;
      ctx.moveTo(w / 2 + Math.cos(a) * 30, h / 2 + Math.sin(a) * 26);
      ctx.lineTo(w / 2 + Math.cos(a + 0.2) * 16, h / 2 + Math.sin(a + 0.2) * 14);
    }
    ctx.stroke();
    const ring = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, 15);
    ring.addColorStop(0, iris);
    ring.addColorStop(0.8, iris);
    ring.addColorStop(1, '#0c0807');
    ctx.fillStyle = ring;
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 15, 0, TAU); ctx.fill();
    ctx.fillStyle = '#050404';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 6.5, 0, TAU); ctx.fill();
    // The lid's shadow across the top of the eye.
    const lid = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.5);
    lid.addColorStop(0, 'rgba(20, 8, 6, 0.7)');
    lid.addColorStop(1, 'rgba(20, 8, 6, 0)');
    ctx.fillStyle = lid;
    ctx.fillRect(0, 0, w, h);
  });
}
