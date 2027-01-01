import { FORMS, SIDES, ball, beard, body, box, head, hoop, mane, moustache, shell, skirts, turned } from './forms.js';
import { sword } from './kit.js';
import { cloth, drape, edge, eye, faced, fur, lamellar, leather, skin, steel, strands, whiskers } from './materials.js';

// Mongol warrior, c.1220: black lamellar laced in red over an olive deel gone
// grey with dust, a broad wind-burnt face with a drooping moustache, a
// fur-brimmed spike helm, felt boots and a sabre.
export function mongol(p, length) {
  const tone = '#b5804f';
  const flesh = skin(tone, { hair: '#15100c', hairy: 0.25, scars: 4 });
  const dust = { fade: 0.9, dirt: 1.2 };
  const deel = drape(0x5a5f36, { wear: dust });
  const hem = drape(0x5a5f36, { wear: dust, fray: { depth: 0.1, teeth: 30, holes: 0.5 } });
  const trim = drape(0xa8883e);
  const lames = lamellar();
  const iron = steel(0x6a6e78);
  const pelt = fur(0x5e4938);
  const boots = leather(0x4a3424);
  const hide = leather(0x5a3a24);
  const sash = cloth(0xa85a22);

  body(p, { torso: deel, arm: deel, hand: flesh, thigh: cloth(0x3a352a), shin: boots, foot: boots, neck: flesh }, { arm: 1.1, toe: 0.85 });

  p.torso.add(shell(FORMS.trunk, 9.5, 37, 1.1, { segments: 24, power: 2.4 }), lames);
  p.torso.add(hoop(10.6, 1.4, 0.8, 1.13), sash, 0, 8, 0);
  p.torso.add(box(1, 9, 2.6, 0.4), sash, 7.6, 3, 4.5);
  // Bow case at the hip.
  p.torso.add(box(3, 17, 5.5, 1).rotateZ(0.5), hide, -5.5, 0, 11);
  // The deel's skirts, their trimmed hem, and laced tassets over them.
  skirts(p, [[10.4, -25.5], [9.8, -14], [8.4, -5], [7.2, 3.5]], hem);
  skirts(p, [[10.5, -22.6], [10.42, -20.6]], trim);
  skirts(p, [[9.9, -12], [9.2, -5], [7.8, 2.5]], lames, Math.PI * 1.15);

  for (const side of SIDES) {
    p[`${side}UpperArm`].add(shell(FORMS.upperArm, -12, 1.5, 2.1, { arc: side === 'front' ? [0.27, 0.73] : [-0.23, 0.23], power: 2.8, segments: 10 }), lames);
    const fore = p[`${side}Forearm`];
    fore.add(shell(FORMS.forearm, -16, -5, 0.6), hide);
    fore.add(turned([[3.3, -20.2], [4.1, -16]], { segments: 12 }), trim);
    p[`${side}Shin`].add(turned([[4.9, -5], [5.5, 0.5]], { segments: 14 }), pelt);
    p[`${side}Foot`].add(ball(1.5, 1.3, 1.1, 1.4), boots, 9, -2.6, 0);
  }

  const sculpt = head(p.head, {
    skin: faced(tone, {
      hair: '#15100c', stubble: 0.35, age: 0.7, sunburn: 1, brows: 0.8,
      scars: [{ from: [3.8, 13], to: [1.7, 9.6], width: 1.3 }, { from: [-1, 17.4], to: [-2.6, 16.4] }],
    }),
    flesh, eye: eye('#24160e'),
  }, { cheek: 1.5, bridge: 0.45, nose: 0.8, wide: 1.2, jaw: 1.15, brow: 0.8, gaunt: 0.1 });
  moustache(p.head, whiskers(0x15100c), 2.6);
  beard(p.head, strands(0x15100c, { fray: { depth: 0.25, teeth: 30 } }), { length: 5, full: 0.5, point: 0.9, top: 6.8 });
  // Two plaits behind the ears.
  mane(p.head, strands(0x15100c, { fray: { depth: 0.12, teeth: 14 } }), 12, { spread: 0.85 });
  // Helm: a tall iron cone with a spike and plume, a fur brim, neck flaps.
  p.head.add(turned([[7.5, 14.8], [7.2, 17.4], [5.7, 21], [3.1, 24.2], [1, 26.4], [0.55, 29.6], [0, 30]], { sx: 1.03, sz: 0.92 }), iron);
  p.head.add(hoop(7.8, 1.8, 1.03, 0.92), pelt, 0, 15.4, 0);
  p.head.add(ball(1.3, 1.2, 2.2, 1.2), strands(0x9a1c1e, { fuzz: { depth: 2.6, droop: 3.4, sweep: -1.2, density: 1.8, layers: 9 } }), -0.4, 30.6, 0);
  p.head.add(shell(FORMS.skull, 5.5, 15, 1.2, { arc: [0.03, 0.47], segments: 14, sculpt }), hide);

  sword(p.weapon, { edge: edge(), grip: hide, fitting: iron }, { length, width: 4.8, curve: 6.5, grip: 8.5, span: 7, clip: 0.6, leaf: 0.22, point: 0.25 });
}
