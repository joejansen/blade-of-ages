import { GAME_WIDTH, GAME_HEIGHT, GROUND_Y } from '../config/constants.js';

// Stage space is the fight's pixel space with depth added: x is the Phaser x,
// y is the height above the floor in pixels (GROUND_Y - Phaser y), z is
// toward the viewer. The fight itself happens on the plane z = 0.
//
// The 3D camera is built so that plane lands exactly where the Phaser camera
// draws it. Everything Phaser still draws over the 3D frame (hit sparks,
// weapon trails, the HUD) therefore lines up without knowing about depth,
// while anything off the plane gets real perspective and parallax.
export const EYE_HEIGHT = 150;     // px above the floor, about chest height
export const EYE_DISTANCE = 1500;  // px in front of the fight plane at zoom 1
export const NEAR = 40;
export const FAR = 12000;

export const toStage = (px, py, z = 0) => ({ x: px, y: GROUND_Y - py, z });

// What a Phaser camera is looking at: the world point at the centre of the
// frame and its zoom.
export const viewOf = cam => ({ cx: cam.scrollX + cam.width / 2, cy: cam.scrollY + cam.height / 2, zoom: cam.zoom });

// The eye and off-axis frustum for a Phaser view. Zooming dollies the eye in
// rather than narrowing the lens, so a push-in shifts the background.
export function fightCamera(view, eyeHeight = EYE_HEIGHT, eyeDistance = EYE_DISTANCE) {
  const distance = eyeDistance / view.zoom;
  const halfW = GAME_WIDTH / (2 * view.zoom);
  const halfH = GAME_HEIGHT / (2 * view.zoom);
  const eye = { x: view.cx, y: eyeHeight, z: distance };
  const centreY = GROUND_Y - view.cy;
  const k = NEAR / distance;
  return {
    eye,
    left: -halfW * k,
    right: halfW * k,
    top: (centreY + halfH - eye.y) * k,
    bottom: (centreY - halfH - eye.y) * k,
    near: NEAR,
    far: FAR,
  };
}

// Where a stage point appears, in Phaser world pixels. A point on the fight
// plane maps to itself.
export function projectToFightPlane(p, eye) {
  const k = eye.z / (eye.z - p.z);
  return { x: eye.x + (p.x - eye.x) * k, y: GROUND_Y - (eye.y + (p.y - eye.y) * k) };
}
