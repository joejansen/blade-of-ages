// How each place is lit, how wet it is, and how its picture is graded.
//
//   sky, ground   ambient light from above and below (linear RGB)
//   key           the distant light: direction toward it (x right, y up,
//                 z toward the camera) and colour (linear RGB)
//   wet           once it has rained: 0 dry .. 1 standing water, soaked cloth
//   gloss         reflection between the puddles (boards, steel, flagstone)
//   rain          0 none .. 1 downpour, while it rains (StageFX.setRain);
//                 slant leans it
//   indoors       no rain in the room itself, only beyond rainRect, the
//                 opening it is seen through (plate x0, y0, x1, y1)
//   fog           rgb, density
//   shaft         rgb, strength of light shafts from above
//   raySource     world point light streams from (sun, moon, doorway)
//   grade         bloom threshold and strength, ray strength, exposure,
//                 contrast, saturation, and shadow/highlight tints
const grade = over => ({
  threshold: 0.64, bloom: 0.62, rays: 0, exposure: 1.22, contrast: 1.12, saturation: 1.12,
  shadows: [1, 1, 1], lights: [1, 1, 1], ...over,
});

export const DEFAULT_RAIN_COLOR = [0.6, 0.7, 0.85];

export const LOOKS = {
  castle: {
    sky: [0.5, 0.58, 0.8], ground: [0.34, 0.24, 0.17],
    key: { dir: [-0.5, 0.75, 0.55], color: [0.7, 0.74, 0.95] },
    wet: 0.85, gloss: 0.26, rain: 0.75, rainColor: [0.55, 0.63, 0.82],
    fog: [0.17, 0.21, 0.31, 0.75],
    grade: grade({ shadows: [0.84, 0.95, 1.2], lights: [1.08, 1.0, 0.9] }),
  },
  dojo: {
    sky: [0.75, 0.68, 0.7], ground: [0.36, 0.25, 0.2],
    key: { dir: [0.15, 0.6, 0.7], color: [0.95, 0.88, 0.85] },
    indoors: true, wet: 0, gloss: 0.42, rain: 0.6, rainColor: [0.75, 0.75, 0.82], rainRect: [345, 173, 935, 515],
    fog: [0.26, 0.22, 0.24, 0.35], shaft: [0.9, 0.78, 0.7, 0.16], raySource: [640, 190],
    grade: grade({ threshold: 0.76, bloom: 0.5, rays: 0.2, exposure: 1.12, shadows: [1.02, 0.93, 1.06], lights: [1.06, 1.0, 0.95] }),
  },
  longship: {
    sky: [0.46, 0.6, 0.78], ground: [0.16, 0.2, 0.26],
    key: { dir: [0.4, 0.75, 0.5], color: [0.62, 0.78, 1.0] },
    wet: 0.95, gloss: 0.32, rain: 1, rainColor: [0.6, 0.74, 0.92], slant: 0.34,
    fog: [0.18, 0.24, 0.32, 0.85],
    grade: grade({ exposure: 1.28, contrast: 1.18, shadows: [0.82, 0.96, 1.22], lights: [0.98, 1.02, 1.05] }),
  },
  colosseum: {
    sky: [0.85, 0.68, 0.45], ground: [0.42, 0.28, 0.15],
    key: { dir: [0.1, 0.7, 0.6], color: [1.1, 0.85, 0.52] },
    wet: 0.55, gloss: 0.06, rain: 0.3, rainColor: [0.95, 0.8, 0.58],
    fog: [0.4, 0.28, 0.15, 0.55], shaft: [1.0, 0.75, 0.42, 0.13], raySource: [640, 60],
    grade: grade({ threshold: 0.78, bloom: 0.5, rays: 0.22, exposure: 1.02, contrast: 1.16, shadows: [0.92, 0.96, 1.1], lights: [1.1, 1.0, 0.86] }),
  },
  steppe: {
    sky: [0.7, 0.78, 0.82], ground: [0.32, 0.34, 0.18],
    key: { dir: [-0.4, 0.8, 0.5], color: [0.9, 0.9, 0.78] },
    wet: 0.45, gloss: 0, rain: 0.5, rainColor: [0.72, 0.78, 0.8], slant: 0.42,
    fog: [0.3, 0.35, 0.33, 0.7],
    grade: grade({ threshold: 0.74, bloom: 0.6, exposure: 1.06, shadows: [0.88, 0.98, 1.1], lights: [1.05, 1.03, 0.92] }),
  },
  thermopylae: {
    sky: [0.62, 0.44, 0.42], ground: [0.38, 0.2, 0.13],
    key: { dir: [0.35, 0.65, 0.6], color: [0.95, 0.6, 0.42] },
    wet: 0.6, gloss: 0.08, rain: 0.45, rainColor: [0.8, 0.62, 0.55],
    fog: [0.28, 0.16, 0.12, 0.8],
    grade: grade({ exposure: 1.32, shadows: [0.92, 0.9, 1.14], lights: [1.12, 0.98, 0.86] }),
  },
  dock: {
    sky: [0.44, 0.48, 0.68], ground: [0.26, 0.2, 0.2],
    key: { dir: [0.05, 0.6, 0.65], color: [0.72, 0.66, 0.82] },
    wet: 0.9, gloss: 0.3, rain: 0.8, rainColor: [0.6, 0.62, 0.8],
    fog: [0.19, 0.19, 0.29, 0.85],
    grade: grade({ threshold: 0.74, bloom: 0.55, exposure: 1.2, contrast: 1.16, shadows: [0.86, 0.94, 1.2], lights: [1.1, 1.0, 0.9] }),
  },
  savanna: {
    sky: [0.85, 0.52, 0.38], ground: [0.42, 0.25, 0.12],
    key: { dir: [0.05, 0.5, 0.65], color: [1.15, 0.72, 0.36] },
    wet: 0.42, gloss: 0, rain: 0.22, rainColor: [1.0, 0.72, 0.5],
    fog: [0.42, 0.22, 0.12, 0.5], shaft: [1.0, 0.6, 0.3, 0.12], raySource: [700, 300],
    grade: grade({ threshold: 0.8, bloom: 0.5, rays: 0.16, exposure: 1.02, contrast: 1.12, shadows: [0.98, 0.9, 1.12], lights: [1.08, 0.99, 0.88] }),
  },
  temple: {
    sky: [0.5, 0.72, 0.55], ground: [0.22, 0.28, 0.14],
    key: { dir: [-0.3, 0.8, 0.5], color: [0.72, 0.95, 0.6] },
    wet: 0.75, gloss: 0.26, rain: 0.7, rainColor: [0.62, 0.8, 0.7],
    fog: [0.17, 0.28, 0.19, 0.95], shaft: [0.7, 1.0, 0.55, 0.16], raySource: [560, 110],
    grade: grade({ threshold: 0.72, bloom: 0.55, exposure: 1.12, rays: 0.12, shadows: [0.86, 1.02, 1.06], lights: [1.06, 1.03, 0.88] }),
  },
  carrier: {
    sky: [0.6, 0.72, 0.88], ground: [0.22, 0.24, 0.28],
    key: { dir: [0.4, 0.75, 0.5], color: [0.8, 0.9, 1.05] },
    wet: 0.8, gloss: 0.32, rain: 0.65, rainColor: [0.68, 0.78, 0.9], slant: 0.3,
    fog: [0.24, 0.29, 0.35, 0.7],
    grade: grade({ threshold: 0.74, bloom: 0.5, exposure: 1.16, contrast: 1.16, shadows: [0.86, 0.97, 1.14], lights: [1.02, 1.01, 1.0] }),
  },
};

export const getLook = id => LOOKS[id] ?? LOOKS.castle;

// The same rain for the plain look, as particle layers: `near` falls in front
// of the fighters, `every` is the ms between drops, `clip` the opening an
// indoor arena sees it through.
export function plainRain(look) {
  if (!look.rain) return [];
  const [r, g, b] = (look.rainColor ?? DEFAULT_RAIN_COLOR).map(v => Math.round(255 * Math.min(1, v) ** (1 / 2.2)));
  const color = (r << 16) | (g << 8) | b;
  const far = { near: false, color, every: 8 / look.rain, clip: look.indoors ? look.rainRect : null };
  return look.indoors ? [far] : [far, { near: true, color, every: 40 / look.rain, clip: null }];
}

// Menus: the same place, quieter, and graded so type stays crisp.
export function menuLook(id) {
  const look = getLook(id);
  return {
    ...look,
    gloss: Math.max(0.3, look.gloss), wet: 0, rain: 0, shaft: undefined, raySource: undefined,
    fog: [...look.fog.slice(0, 3).map(v => v * 0.55), look.fog[3] * 0.6],
    grade: { ...look.grade, threshold: 0.72, bloom: 0.42, rays: 0, exposure: 1.06, contrast: 1.03, saturation: 1.05 },
  };
}
