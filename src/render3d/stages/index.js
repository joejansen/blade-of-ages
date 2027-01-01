import { buildCastle } from './castle.js';

// Arenas built in 3D so far. Every other arena borrows the castle until it
// has a build of its own.
const STAGES = { castle: buildCastle };

export const hasStage3D = id => Boolean(STAGES[id]);

// Builds an arena into stage.scene; returns { update(dt, time), setRain(on),
// dispose() } for whatever the scene graph does not own.
export function buildStage(stage, arenaId) {
  return (STAGES[arenaId] ?? buildCastle)(stage);
}
