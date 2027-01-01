import * as THREE from 'three';
import { material, surface, duskSky, duskEnvironment, softDot, flameShape, bannerCloth } from '../surfaces3d.js';
import { LIGHT_UNIT } from '../units.js';

// A castle bailey at dusk, in stage space (fightCamera.js): the fight runs
// along z = 0 between x = 36 and 1244; the gatehouse wall stands 1000px
// behind it and the keep rises beyond that.
const TILE = 256;       // pixels of wall per repeat of the masonry
const WALL_Z = -1000;   // face of the curtain wall
const WALL_H = 360;
const BRAZIERS = [[272, -130], [1008, -130]];

// A box whose texture keeps its scale whatever the box's size.
function box(w, h, d, tile = TILE) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) {
    const k = f * 4 + i;
    uv.setXY(k, uv.getX(k) * faces[f][0] / tile, uv.getY(k) * faces[f][1] / tile);
  }
  return g;
}

function tube(radius, height, tile = TILE, top = radius) {
  const g = new THREE.CylinderGeometry(top, radius, height, 32, 1, false);
  const uv = g.attributes.uv;
  const around = Math.max(1, Math.round(2 * Math.PI * radius / tile));
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, uv.getY(i) * height / tile);
  return g;
}

const lathe = (points, segments = 24) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), segments);

export function buildCastle(stage) {
  const { scene } = stage;
  const root = new THREE.Group();
  scene.add(root);
  const add = (geometry, mat, x, y, z, { cast = true, receive = true, parent = root } = {}) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    parent.add(mesh);
    return mesh;
  };
  const arena = options => stage.shade(options);

  const stone = arena(material('ashlar', { color: 0xd8d2c8 }));
  const keepStone = arena(material('ashlar', { color: 0xa9a7b0 }));
  const slate = arena(material('ashlar', { color: 0x4a4e60, roughness: 0.9 }));
  const iron = arena(material('steel', { color: 0x34343a, roughness: 1.6 }));
  const wood = arena(material('wood', { color: 0xffffff }));
  const floorMaterial = stage.reflective(material('flagstones', { color: 0xffffff, repeat: [14000 / 640, 10000 / 640], envMapIntensity: 0.5 }));
  const glow = arena(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.0, 0.3) }));
  const dark = arena(new THREE.MeshBasicMaterial({ color: 0x030405 }));

  // --- Sky, light and air ---------------------------------------------------
  const sky = add(new THREE.PlaneGeometry(16000, 3800), arena(new THREE.MeshBasicMaterial({ map: duskSky(), fog: false, color: new THREE.Color(1.35, 1.3, 1.3) })), 640, 1500, -8000, { cast: false, receive: false });
  sky.frustumCulled = false;
  // Distance haze in the materials, and over it the mist and firelight of
  // the air pass (atmosphere.js).
  scene.fog = new THREE.FogExp2(0x3a3f5c, 0.00017);

  const pmrem = new THREE.PMREMGenerator(stage.renderer);
  const environment = duskEnvironment();
  const lighting = pmrem.fromEquirectangular(environment);
  scene.environment = lighting.texture;
  scene.environmentIntensity = 0.75;
  environment.dispose();
  pmrem.dispose();

  root.add(new THREE.HemisphereLight(0x8d9bd8, 0x4b3829, 0.85));
  // Cool skylight from the viewer's left; the only shadow caster.
  const key = new THREE.DirectionalLight(0xb9c3ff, 2.3);
  key.position.set(640 - 1100, 1650, -300 + 1210);
  key.target.position.set(640, 0, -300);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -1150, right: 1150, top: 900, bottom: -900, near: 200, far: 5200 });
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 1.5;
  key.shadow.radius = 3;
  root.add(key, key.target);
  // The last of the sunset, low behind the fighters: a warm edge on armour.
  const rim = new THREE.DirectionalLight(0xff9450, 1.7);
  rim.position.set(640 - 1300, 620, -1500);
  rim.target.position.set(640, 100, 0);
  root.add(rim, rim.target);

  // --- Ground ---------------------------------------------------------------
  const floor = add(new THREE.PlaneGeometry(14000, 10000).rotateX(-Math.PI / 2), floorMaterial, 640, 0, -3500, { cast: false });
  floor.frustumCulled = false;

  // --- Curtain wall and gatehouse -------------------------------------------
  add(box(4300, WALL_H, 140), stone, 650, WALL_H / 2, WALL_Z - 70);
  const merlon = box(46, 52, 140);
  const crenels = (count, place) => {
    const mesh = new THREE.InstancedMesh(merlon, stone, count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < count; i++) mesh.setMatrixAt(i, place(m, i));
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  };
  crenels(46, (m, i) => m.makeTranslation(-1470 + i * 92, WALL_H + 26, WALL_Z - 70));

  const arch = new THREE.Shape();
  arch.moveTo(-250, 0);
  arch.lineTo(-95, 0);
  arch.lineTo(-95, 170);
  arch.absarc(0, 170, 95, Math.PI, 0, true);
  arch.lineTo(95, 0);
  arch.lineTo(250, 0);
  arch.lineTo(250, 540);
  arch.lineTo(-250, 540);
  arch.closePath();
  const gate = new THREE.ExtrudeGeometry(arch, { depth: 240, bevelEnabled: false, curveSegments: 16 });
  for (let i = 0, uv = gate.attributes.uv; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE, uv.getY(i) / TILE);
  add(gate, stone, 640, 0, WALL_Z - 140);
  crenels(6, (m, i) => m.makeTranslation(640 - 230 + i * 92, 540 + 26, WALL_Z + 30));
  // The passage: black beyond a half-raised portcullis.
  add(new THREE.PlaneGeometry(210, 280), dark, 640, 140, WALL_Z - 120, { cast: false, receive: false });
  for (let i = 0; i < 7; i++) add(new THREE.CylinderGeometry(3.5, 3.5, 150, 6), iron, 640 - 78 + i * 26, 195, WALL_Z + 60);
  for (let i = 0; i < 3; i++) add(new THREE.BoxGeometry(190, 6, 6), iron, 640, 140 + i * 48, WALL_Z + 60);

  const tower = (x, z, radius, height, mat, windows = []) => {
    add(tube(radius, height), mat, x, height / 2, z);
    const ring = Math.round(2 * Math.PI * radius / 92);
    crenels(ring, (m, i) => {
      const a = i / ring * Math.PI * 2;
      return m.makeRotationY(a).setPosition(x + Math.sin(a) * (radius - 14), height + 26, z + Math.cos(a) * (radius - 14));
    });
    add(new THREE.ConeGeometry(radius * 1.02, radius * 1.5, 28), slate, x, height + radius * 0.75 + 30, z);
    for (const [dx, y] of windows) add(new THREE.PlaneGeometry(9, 36), glow, x + dx, y, z + Math.sqrt(radius * radius - dx * dx) + 1, { cast: false, receive: false });
  };
  tower(640 - 345, WALL_Z - 30, 130, 640, stone, [[20, 450]]);
  tower(640 + 345, WALL_Z - 30, 130, 640, stone, [[-30, 470]]);

  // --- The keep, far side of the bailey -------------------------------------
  add(box(900, 1150, 520), keepStone, 1010, 575, -2500);
  add(box(1300, 620, 200), keepStone, 250, 310, -2300);
  tower(520, -2380, 170, 1400, keepStone, [[40, 1050], [-60, 760]]);
  tower(1530, -2420, 190, 1280, keepStone, [[-50, 900]]);
  tower(-420, -2250, 150, 900, keepStone, [[30, 640]]);
  for (const [x, y] of [[840, 760], [1010, 930], [1180, 700], [1090, 480]]) add(new THREE.PlaneGeometry(22, 60), glow, x, y, -2239, { cast: false, receive: false });

  // --- Side walls running toward the viewer ---------------------------------
  for (const x of [-470, 1750]) {
    add(box(140, WALL_H, 1700), stone, x, WALL_H / 2, WALL_Z + 850);
    crenels(18, (m, i) => m.makeRotationY(Math.PI / 2).setPosition(x, WALL_H + 26, WALL_Z + 40 + i * 92));
  }

  // --- Banners ---------------------------------------------------------------
  const bannerMaps = { map: bannerCloth(), normalMap: surface('cloth').normalMap };
  const bannerMaterial = arena(new THREE.MeshStandardMaterial({ ...bannerMaps, roughness: 0.92, side: THREE.DoubleSide }));
  const bannerShape = new THREE.PlaneGeometry(70, 210, 1, 8).translate(0, -105, 0);
  const banners = [70, 400, 880, 1210].map((x, i) => {
    add(new THREE.CylinderGeometry(3, 3, 90, 6).rotateZ(Math.PI / 2), iron, x, 338, WALL_Z + 12);
    const banner = add(bannerShape, bannerMaterial, x, 336, WALL_Z + 10);
    banner.userData.phase = i * 1.7;
    return banner;
  });

  // --- Braziers ---------------------------------------------------------------
  const flameTexture = flameShape();
  const dot = softDot();
  const coal = arena(new THREE.MeshStandardMaterial({ color: 0x120a06, emissive: new THREE.Color(1, 0.28, 0.05), emissiveIntensity: 5, roughness: 1 }));
  const bowl = lathe([[0, 96], [20, 98], [30, 108], [34, 123], [31, 125], [27, 112], [0, 105]]);
  const fires = BRAZIERS.map(([x, z], n) => {
    add(bowl, iron, x, 0, z);
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.5;
      const leg = add(new THREE.CylinderGeometry(3, 3, 116, 6), iron, x + Math.sin(a) * 17, 55, z + Math.cos(a) * 17);
      leg.rotation.set(Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2);
    }
    add(new THREE.SphereGeometry(27, 16, 8).scale(1, 0.35, 1), coal, x, 119, z, { cast: false, receive: false });
    const light = new THREE.PointLight(0xff9244, LIGHT_UNIT, 1700, 2);
    light.position.set(x, 185, z + 20);
    root.add(light);
    const flames = Array.from({ length: 6 }, (_, i) => {
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: flameTexture, color: new THREE.Color(2.6, 0.95 - i * 0.07, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      }));
      sprite.center.set(0.5, 0.12);
      sprite.userData = { phase: i * 1.37 + n * 2.1, x: x + (i - 2.5) * 6, z: z + (i % 2) * 6 - 3 };
      root.add(sprite);
      return sprite;
    });
    return { light, flames, x, z, seed: n * 3.3 };
  });

  // Embers lifting off the fires.
  const EMBERS = 90;
  const emberPositions = new Float32Array(EMBERS * 3);
  const embers = Array.from({ length: EMBERS }, (_, i) => ({ life: i / EMBERS * 3.5, fire: i % 2, vx: 0, vz: 0, vy: 0, max: 3.5 }));
  const emberGeometry = new THREE.BufferGeometry();
  emberGeometry.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberPoints = new THREE.Points(emberGeometry, new THREE.PointsMaterial({
    map: dot, size: 15, color: new THREE.Color(6, 2, 0.4), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
  }));
  emberPoints.frustumCulled = false;
  root.add(emberPoints);

  // --- Clutter ----------------------------------------------------------------
  const barrel = lathe([[0, 0], [26, 0], [31, 20], [33, 46], [31, 72], [26, 92], [0, 92]]);
  for (const [x, z, s] of [[110, -900, 1], [176, -880, 0.9], [140, -830, 1.05], [1420, -910, 1]]) {
    const b = add(barrel, wood, x, 0, z);
    b.scale.setScalar(s);
    for (const y of [15, 77]) add(new THREE.TorusGeometry(29.3, 1.6, 6, 24).rotateX(Math.PI / 2), iron, x, y * s, z).scale.setScalar(s);
  }
  for (const [x, y, z, s, turn] of [[1130, 45, -900, 90, 0.2], [1235, 40, -870, 80, -0.3], [1160, 125, -900, 70, 0.5], [-250, 50, -600, 100, 0.1]]) {
    add(box(s, s, s, 128), wood, x, y, z).rotation.y = turn;
  }
  // Fallen masonry close to the viewer, for depth.
  for (const [x, z, w, h, d, turn] of [[318, 640, 150, 36, 110, 0.12], [420, 700, 70, 24, 60, -0.4], [965, 650, 130, 32, 100, -0.15], [880, 720, 60, 22, 70, 0.5]]) {
    add(box(w, h, d, 180), stone, x, h / 2, z).rotation.y = turn;
  }

  // --- Rain -------------------------------------------------------------------
  const DROPS = 1000;
  const VOLUME = { x0: -300, x1: 1600, y1: 950, z0: -950, z1: 700 };
  const drops = Array.from({ length: DROPS }, (_, i) => ({
    x: VOLUME.x0 + ((i * 0.6180339) % 1) * (VOLUME.x1 - VOLUME.x0),
    y: ((i * 0.7548776) % 1) * VOLUME.y1,
    z: VOLUME.z0 + ((i * 0.5698402) % 1) * (VOLUME.z1 - VOLUME.z0),
    speed: 1500 + (i % 7) * 60,
  }));
  const rainPositions = new Float32Array(DROPS * 6);
  const rainGeometry = new THREE.BufferGeometry();
  rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({ color: 0xaebfe8, transparent: true, opacity: 0, depthWrite: false }));
  rain.frustumCulled = false;
  rain.visible = false;
  root.add(rain);
  // Where the rain lands: each drop's splash jumps and is gone.
  const SPLASHES = 260;
  const splashes = Array.from({ length: SPLASHES }, (_, i) => ({ t: (i * 0.6180339) % 1, rate: 3 + (i % 5) * 0.5 }));
  const splashPositions = new Float32Array(SPLASHES * 3);
  const splashGeometry = new THREE.BufferGeometry();
  splashGeometry.setAttribute('position', new THREE.BufferAttribute(splashPositions, 3));
  const splash = new THREE.Points(splashGeometry, new THREE.PointsMaterial({
    map: softDot(), color: 0xbccdf0, size: 11, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  splash.frustumCulled = false;
  splash.visible = false;
  root.add(splash);
  const weather = { raining: false, fall: 0, wet: 0 };

  stage.setAir({
    color: 0x454b68, sun: 0xb06a4c, toSun: [-1, 0.1, -0.55], density: 0.00017, height: 300,
    glow: 0xff8a3a, lights: BRAZIERS.map(([x, z]) => [x, 135, z]),
  });

  function update(dt, time) {
    const burning = [];
    for (const fire of fires) {
      const flicker = 0.82 + 0.12 * Math.sin(time * 11 + fire.seed) + 0.1 * Math.sin(time * 23.7 + fire.seed * 2);
      // Rain beats the fires down but does not put them out.
      burning.push(flicker * (1 - weather.wet * 0.3));
      fire.light.intensity = LIGHT_UNIT * 1.25 * burning.at(-1);
      for (const sprite of fire.flames) {
        const { phase, x, z } = sprite.userData;
        const cycle = (time * 1.5 + phase) % 1;
        const sway = Math.sin(time * 6 + phase * 3) * 4;
        sprite.position.set(x + sway * cycle, 116 + cycle * 26, z);
        const size = (1 - cycle * 0.55) * (0.85 + 0.15 * Math.sin(time * 17 + phase));
        sprite.scale.set(26 * size, 70 * size * (0.8 + cycle * 0.5), 1);
        sprite.material.opacity = Math.min(1, cycle * 6) * (1 - cycle) * 1.2;
      }
    }
    for (let i = 0; i < EMBERS; i++) {
      const e = embers[i];
      e.life += dt;
      if (e.life >= e.max) {
        const [fx, fz] = BRAZIERS[e.fire];
        emberPositions.set([fx + (Math.random() - 0.5) * 36, 125, fz + (Math.random() - 0.5) * 30], i * 3);
        Object.assign(e, { life: 0, max: 2 + Math.random() * 2.5, vx: (Math.random() - 0.3) * 50, vy: 90 + Math.random() * 110, vz: (Math.random() - 0.5) * 40 });
      }
      emberPositions[i * 3] += (e.vx + Math.sin(time * 3 + i) * 22) * dt;
      emberPositions[i * 3 + 1] += e.vy * dt;
      emberPositions[i * 3 + 2] += e.vz * dt;
    }
    emberGeometry.attributes.position.needsUpdate = true;
    for (const banner of banners) {
      banner.rotation.x = Math.sin(time * 1.3 + banner.userData.phase) * 0.05;
      banner.rotation.z = Math.sin(time * 0.9 + banner.userData.phase * 2) * 0.025;
    }

    // The rain comes on over two seconds; the ground soaks more slowly.
    weather.fall += ((weather.raining ? 1 : 0) - weather.fall) * Math.min(1, dt / 0.7);
    weather.wet += ((weather.raining ? 1 : 0) - weather.wet) * Math.min(1, dt / 4);
    floorMaterial.roughness = 1 - weather.wet * 0.62;
    floorMaterial.color.setScalar(1 - weather.wet * 0.38);
    stage.setWeather(weather.wet, burning);
    splash.visible = weather.fall > 0.02;
    if (splash.visible) {
      splash.material.opacity = weather.fall * 0.5;
      for (let i = 0; i < SPLASHES; i++) {
        const p = splashes[i];
        p.t += dt * p.rate;
        if (p.t >= 1) {
          p.t %= 1;
          splashPositions[i * 3] = VOLUME.x0 + Math.random() * (VOLUME.x1 - VOLUME.x0);
          splashPositions[i * 3 + 2] = -700 + Math.random() * 1350;
        }
        splashPositions[i * 3 + 1] = 2 + Math.sin(p.t * Math.PI) * 9;
      }
      splashGeometry.attributes.position.needsUpdate = true;
    }
    rain.visible = weather.fall > 0.02;
    if (rain.visible) {
      rain.material.opacity = weather.fall * 0.34;
      for (let i = 0; i < DROPS; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        d.x -= d.speed * 0.12 * dt;
        if (d.y < 0) { d.y += VOLUME.y1; d.x = VOLUME.x0 + Math.random() * (VOLUME.x1 - VOLUME.x0); }
        rainPositions.set([d.x, d.y, d.z, d.x + 5.5, d.y + 46, d.z], i * 6);
      }
      rainGeometry.attributes.position.needsUpdate = true;
    }
  }

  return { update, setRain(raining) { weather.raining = raining; }, dispose() { lighting.dispose(); } };
}
