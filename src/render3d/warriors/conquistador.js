import * as THREE from 'three';
import { painted, slashed } from '../surfaces3d.js';
import { detail } from './detail.js';
import { FORMS, SIDES, ball, beard, body, box, cloak, hair, head, hoop, moustache, plume, reach, shell, skirts, slab, turned } from './forms.js';
import { sword } from './kit.js';
import { bright, cloth, drape, edge, eye, faced, feather, leather, skin, steel, strands, whiskers } from './materials.js';

// Spanish conquistador, c.1520: a blackened morion and peascod cuirass going
// to rust at the edges, gilt worn thin, slashed sleeves showing crimson, a
// long fever-thin face with a pointed beard, tall boots, a long rapier.
export function conquistador(p, length) {
  const tone = '#bd9070';
  const flesh = skin(tone, { hair: '#15100d', hairy: 0.5, scars: 2 });
  const plate = steel(0x50535d, { roughness: 0.8, wear: { rust: 0.42 } });
  const brim = steel(0x50535d, { roughness: 0.8, side: THREE.DoubleSide, wear: { rust: 0.42 } });
  const gold = bright(0xcfa851, { roughness: 0.75 });
  const slits = slashed('#2e2630', '#a01c2c');
  slits.wrapS = slits.wrapT = THREE.RepeatWrapping;
  slits.repeat.set(2, 1);
  const puffed = detail(painted(slits, 'cloth', { repeat: 6, roughness: 0.9 }), { fade: 0.5, dirt: 0.8, blood: 0.12, wounds: 0.5 });
  const boots = leather(0x3e2a1e);
  const gloves = leather(0x4a3222);
  const black = strands(0x1a1412);

  body(p, { torso: cloth(0x2e2630), arm: puffed, hand: gloves, thigh: cloth(0x3d3a46), shin: boots, foot: boots, neck: flesh });

  // Peascod cuirass: gold at the waist and neck, a belly drawn to a point.
  p.torso.add(shell(FORMS.trunk, 6.5, 38.6, 0.9, { segments: 24, power: 2.3 }), plate);
  p.torso.add(ball(6.6, 0.72, 1.3, 1.02), plate, 5.4, 14, 0);
  p.torso.add(box(0.6, 19, 0.8, 0.2).rotateZ(0.09), gold, reach(22) + 1.1, 22, 0);
  p.torso.add(hoop(10.3, 0.5, 0.8, 1.13), gold, 0, 6.8, 0);
  p.torso.add(turned([[6.6, 38.4], [5, 42.6]], { sx: 0.95, sz: 1.05 }), plate);
  skirts(p, [[9.2, -10], [8.6, -4], [7.4, 3]], plate, Math.PI * 1.15);
  skirts(p, [[9.35, -10.6], [9.25, -9.2]], gold, Math.PI * 1.15);

  for (const side of SIDES) {
    p[`${side}UpperArm`].add(ball(6.6, 1, 1.05, 1.05), puffed, 0, -2.6, 0);
    p[`${side}Forearm`].add(turned([[3.4, -20.4], [4.6, -15]], { segments: 12 }), gloves);
    // Puffed trunk hose, and boots turned down below the knee.
    p[`${side}Thigh`].add(ball(7.8, 1.05, 1.1, 1), puffed, 0, -5.6, 0);
    p[`${side}Thigh`].add(shell(FORMS.thigh, -28, -19, 0.55), boots);
    p[`${side}Shin`].add(turned([[5.3, -5], [6.1, 0.4], [5.7, 1.4]], { segments: 14 }), boots);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#15100d', beard: 0.7, stubble: 0.5, age: 0.8, gaunt: 0.8, brows: 1.2,
      scars: [{ from: [3.1, 13.2], to: [3.7, 10], width: 1.1 }],
    }),
    flesh, eye: eye('#4a5a60'),
  }, { nose: 1.25, hook: 0.55, jaw: 0.85, chin: 1.35, gaunt: 0.8, brow: 1.05 });
  hair(p.head, black, { to: 9.5, top: 15.4, sculpt });
  beard(p.head, strands(0x1a1412, { fray: { depth: 0.2, teeth: 26 } }), { length: 6.5, full: 0.72, point: 0.9, top: 8.2 });
  moustache(p.head, whiskers(0x1a1412), 0.7);
  p.head.add(hoop(5.2, 1.2, 1, 1.05), cloth(0xcfc8b6, { repeat: [12, 1] }), 0, 3, 0);
  // Morion: bowl, high comb, a brim swept up to a point fore and aft, a plume.
  p.head.add(shell(FORMS.skull, 15.2, 21.3, 0.9, { segments: 20 }), plate);
  p.head.add(slab([[-8, 17.4], [-7.2, 22], [-3.6, 25.4], [0.5, 26.5], [4.6, 25.2], [7.8, 21.6], [8.4, 17.4]], 1, 0.3), plate);
  const sweep = turned([[7.2, 15.6], [12.8, 15]], { sx: 1.28, sz: 0.8, segments: 28 });
  const at = sweep.attributes.position;
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + 0.03 * at.getX(i) ** 2 - 0.8);
  sweep.computeVertexNormals();
  p.head.add(sweep, brim);
  p.head.add(hoop(7.75, 0.4, 1.03, 0.92), gold, 0, 15.5, 0);
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    p.head.add(ball(0.34), gold, Math.sin(a) * 8.15, 16.3, Math.cos(a) * 7.25);
  }
  plume(p.head, feather(0x8a1620), [-7.6, 17.5, 0], { count: 4, length: 14, width: 4, fan: 0.7, lean: -1.25, bend: 0.4, depth: 1.6 });

  cloak(p.cape, drape(0x352c3a, { fray: { depth: 0.1, teeth: 20, holes: 0.7 } }), 25, { width: 1.05 });
  sword(p.weapon, { edge: edge(), grip: gloves, fitting: gold }, { length, width: 1.8, grip: 8, guard: 'cup', span: 13, pommel: 1.3, point: 0.5, thickness: 0.8 });
}
