import * as THREE from 'three';
import { material } from '../surfaces3d.js';
import { detail } from './detail.js';
import { eyeball, skinMaps } from './skin.js';

// The materials fighters are dressed in. Colours are the albedo under the
// stage's dusk light, so they run lighter than the 2D art's inks.
//
// Every one carries wear (detail.js). WEAR is how each kind of stuff ages;
// any factory takes `wear` to override it, `fray` to tear its hem and `fuzz`
// to stand strands off it: steel(0x868c96, { wear: { rust: 0.6 } }).

const WEAR = {
  steel: { scratches: 0.7, rust: 0.2, dirt: 0.5, edge: 0.5, blood: 0.08, wounds: 0.3 },
  bright: { scratches: 0.7, dirt: 0.45, edge: 0.45, blood: 0.06, wounds: 0.3 },
  edge: { scratches: 0.3, rust: 0.08, dirt: 0.15, edge: 0.3, blood: 0.4, wounds: 0.5, relief: 0.15 },
  mail: { rust: 0.3, dirt: 0.6, blood: 0.1, wounds: 0.4, relief: 0.15 },
  lamellar: { scratches: 0.6, dirt: 0.55, edge: 0.4, blood: 0.08, wounds: 0.3 },
  cloth: { fade: 0.6, dirt: 0.75, blood: 0.14, wounds: 0.6, relief: 0.25 },
  leather: { scratches: 0.55, fade: 0.35, dirt: 0.8, edge: 0.5, blood: 0.06, wounds: 0.35 },
  wood: { scratches: 0.6, fade: 0.3, dirt: 0.5, blood: 0.05, wounds: 0.2 },
  fur: { dirt: 0.5, blood: 0.06, wounds: 0.3, relief: 0 },
  skin: { dirt: 0.55, blood: 0.08, wounds: 0.8, relief: 0.15 },
};

function worn(kind, options, build) {
  const { wear, fray, fuzz, ...rest } = options;
  return detail(build(rest), { ...WEAR[kind], ...wear, fray, fuzz });
}

export const steel = (color = 0x868c96, options = {}) => worn('steel', options, rest => material('steel', { color, roughness: 0.95, envMapIntensity: 2.2, ...rest }));
// Gold, brass and bronze: scratched and dulled, never rusted.
export const bright = (color, options = {}) => worn('bright', options, rest => material('steel', { color, roughness: 0.82, envMapIntensity: 2.2, ...rest }));
export const edge = (options = {}) => worn('edge', options, rest => material('steel', { color: 0xd4dae2, roughness: 0.9, envMapIntensity: 2.8, ...rest }));
export const mail = (color = 0x6c7079, options = {}) => worn('mail', options, rest => material('mail', { color, repeat: [6, 5], normalScale: 0.9, ...rest }));
export const lamellar = (repeat = [5, 3], options = {}) => worn('lamellar', options, rest => material('lamellar', { repeat, side: THREE.DoubleSide, ...rest }));
export const cloth = (color, options = {}) => worn('cloth', options, rest => material('cloth', { color, repeat: 8, metalness: 0, ...rest }));
export const drape = (color, options = {}) => cloth(color, { side: THREE.DoubleSide, ...options });
export const leather = (color = 0x4a2c1a, options = {}) => worn('leather', options, rest => material('leather', { color, repeat: 2, metalness: 0, ...rest }));
export const wood = (color = 0xc9b9a0, options = {}) => worn('wood', options, rest => material('wood', { color, metalness: 0, ...rest }));
export const glow = (color, intensity) => new THREE.MeshStandardMaterial({ color: 0x020305, emissive: color, emissiveIntensity: intensity, roughness: 1 });
export const dark = () => new THREE.MeshStandardMaterial({ color: 0x050405, roughness: 1 });

// A pelt: the fur surface under a coat of strands.
export const fur = (color, options = {}) => worn('fur', { fuzz: { depth: 1.5, droop: 0.55, density: 1.7, layers: 7 }, ...options },
  rest => material('fur', { color, repeat: [3, 1.5], metalness: 0, ...rest }));
// Hair, a beard, a crest: finer strands, lying closer.
export const strands = (color, options = {}) => worn('fur', { fuzz: { depth: 0.8, droop: 0.3, comb: 150, layers: 8 }, ...options },
  rest => material('hair', { color, repeat: [3, 1], metalness: 0, roughness: 0.9, ...rest }));
// A moustache, a brow: short and close.
export const whiskers = (color, options = {}) => strands(color, { repeat: [1, 1], fuzz: { depth: 0.34, droop: 0.2, comb: 26, wave: 2, clump: 1, layers: 5 }, ...options });
// A feather for quill() and plume(): cut to shape by the surface's alpha.
export const feather = (color, options = {}) => material('feather', { color, metalness: 0, roughness: 1, side: THREE.DoubleSide, alphaTest: 0.5, alphaToCoverage: true, ...options });

// Painted skin (skin.js). The tone is painted into the map.
function flesh(maps, options) {
  const { wear, ...rest } = options;
  return detail(new THREE.MeshStandardMaterial({ ...maps, roughness: 0.66, metalness: 0, envMapIntensity: 0.5, ...rest }), { ...WEAR.skin, ...wear });
}
// Limbs, hands and feet. look: skin.js limb().
export const skin = (tone, look = {}, options = {}) => flesh(skinMaps('limb', tone, look), options);
// A face for head(). look: skin.js portrait().
export const faced = (tone, look = {}, options = {}) => flesh(skinMaps('portrait', tone, look), options);
// A bare trunk. look: skin.js torso().
export const bared = (tone, look = {}, options = {}) => flesh(skinMaps('torso', tone, look), options);
export const eye = iris => new THREE.MeshStandardMaterial({ map: eyeball(iris), roughness: 0.12, metalness: 0, envMapIntensity: 1.4 });
