import * as THREE from 'three';
import { FORMS, SIDES, ball, beard, body, box, hair, head, hoop, mane, moustache, plume, reach, shell, skirts, turned } from './forms.js';
import { sword } from './kit.js';
import { bright, cloth, dark, drape, edge, eye, faced, feather, glow, leather, skin, strands, whiskers, wood } from './materials.js';

// Caribbean pirate captain, c.1715: an oxblood coat gone pale with salt and
// ragged at the skirts, a gaunt hooked face under a patch, slow match
// smouldering in a beard to his belt, a nicked cutlass.
export function pirate(p, length) {
  const tone = '#b58058';
  const flesh = skin(tone, { hair: '#1c1614', hairy: 0.7, scars: 5 });
  const salt = { fade: 1, dirt: 0.8, blood: 0.2 };
  const coat = drape(0x5e1e26, { wear: salt });
  const tails = drape(0x5e1e26, { wear: salt, fray: { depth: 0.14, teeth: 24, holes: 0.7 } });
  const sash = cloth(0xa01c2a);
  const felt = drape(0x2a262e, { repeat: 4, wear: { fade: 0.9, dirt: 0.6 } });
  const boots = leather(0x3e2a1e, { wear: { scratches: 0.8 } });
  const brass = bright(0xc9a24e);
  const black = strands(0x1c1718);
  const ragged = strands(0x1c1718, { fray: { depth: 0.22, teeth: 30 }, fuzz: { depth: 1.1, droop: 0.5, comb: 150, clump: 14, wave: 7, layers: 9 } });
  const patch = dark();

  body(p, { torso: cloth(0xa89c80, { wear: { dirt: 1.4, blood: 0.25 } }), arm: coat, hand: flesh, thigh: cloth(0x34323e), shin: boots, foot: boots, neck: flesh }, { arm: 1.14 });

  // The coat hangs open over the shirt, buttons down one edge.
  p.torso.add(shell(FORMS.trunk, 1, 40.2, 1.15, { arc: [-0.2, 0.7], segments: 22, power: 2.3 }), coat);
  for (let y = 13; y < 34; y += 4.2) p.torso.add(ball(0.75), brass, reach(y) + 0.7, y, 4.6);
  p.torso.add(hoop(10.5, 1.6, 0.81, 1.12), sash, 0, 8, 0);
  p.torso.add(box(1, 11, 3, 0.4), sash, 6.6, 1.5, -5.5);
  p.torso.add(hoop(11.6, 0.8, 0.86, 1.14).rotateX(0.62), leather(), 0, 24, 0);
  // A pistol through the sash.
  p.torso.add(box(2, 8, 2, 0.5).rotateZ(-0.6), wood(0x8a6a4a), 8.4, 10, 3);
  skirts(p, [[10.8, -24], [10, -13], [8.5, -4], [7.3, 3.5]], tails);

  for (const side of SIDES) {
    const fore = p[`${side}Forearm`];
    fore.add(turned([[4.7, -19.6], [5.4, -13]], { segments: 12 }), coat);
    fore.add(hoop(5.4, 0.35), brass, 0, -13.2, 0);
    p[`${side}Shin`].add(turned([[5.4, -6.5], [6.5, -1], [6.1, 0.2]], { segments: 14 }), boots);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#141012', beard: 0.9, brows: 1.7, age: 0.95, gaunt: 1, sunburn: 0.8,
      scars: [{ from: [2, 18.2], to: [3.1, 15.9], width: 1.2 }, { from: [-2.6, 12], to: [-4.2, 9.4], stitched: true }],
    }),
    flesh, eye: eye('#3a2a1c'),
  }, { gaunt: 1.1, hook: 1, nose: 1.15, brow: 1.25, jaw: 0.9, cheek: 1.15, frown: 1 });
  hair(p.head, black, { to: 7.5, top: 16.8, sculpt });
  mane(p.head, ragged, 15, { spread: 1.1 });
  beard(p.head, ragged, { length: 12.5, full: 1, point: 0.45, top: 8.8 });
  moustache(p.head, whiskers(0x1c1718), 1.8);
  for (const z of [-2.6, 2.4]) p.head.add(ball(0.45), glow(0xff5a2a, 4), 7.4, -1 + z * 0.5, z);
  p.head.add(ball(2.1, 0.42, 0.95, 1), patch, 5.85, 13.8, 2.8);
  p.head.add(hoop(6.75, 0.25, 1.02, 0.93).rotateZ(0.16), patch, 0, 14.6, 0);
  // Tricorn: a low crown and a brim cocked up on three sides, a draggled plume.
  p.head.add(turned([[7, 16.6], [6.7, 20.2], [5.8, 21.6], [0, 22]], { sx: 1.03, sz: 0.93 }), felt);
  p.head.add(new THREE.CylinderGeometry(14, 7.1, 3.8, 3, 1, true).rotateY(Math.PI / 2), felt, 0, 18.6, 0);
  p.head.add(turned([[6.8, 16.7], [9.6, 16.7]], { segments: 12 }), felt);
  plume(p.head, feather(0xc8c0ae), [-3, 19, 5.5], { count: 2, length: 16, width: 4.6, fan: 0.35, lean: -1, bend: 0.4, depth: 1.5 });

  sword(p.weapon, { edge: edge({ wear: { rust: 0.25 } }), grip: leather(0x2a1a12), fitting: brass }, { length, width: 6, curve: 4.6, grip: 7.6, guard: 'shell', clip: 0.75, leaf: 0.2, point: 0.3 });
}
