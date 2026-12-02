// Map sanity: every hiding spot and door is reachable from the spawn, nothing spawns inside furniture,
// and line-of-sight behaves (walls block, open doorways don't).
import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME } from '../shared/constants.js';
import {
  SPOTS, DOORS, SPAWNS, STATIC_SOLIDS, STATIC_OCCLUDERS, WORLD, FURNITURE, circleHits, canSee, solidsFor,
  distToBox, moveCircle, roomAt,
} from '../shared/map.js';

const R = GAME.PLAYER_RADIUS;

function reachableGrid(solids, start) {
  const step = 0.2;
  const nx = Math.ceil((WORLD.x2 - WORLD.x1) / step), nz = Math.ceil((WORLD.z2 - WORLD.z1) / step);
  const free = (i, k) => !circleHits(WORLD.x1 + i * step, WORLD.z1 + k * step, R, solids);
  const seen = new Uint8Array(nx * nz);
  const si = Math.round((start.x - WORLD.x1) / step), sk = Math.round((start.z - WORLD.z1) / step);
  assert.ok(free(si, sk), 'start cell must be free');
  const q = [[si, sk]]; seen[sk * nx + si] = 1;
  while (q.length) {
    const [i, k] = q.pop();
    for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = i + di, b = k + dk;
      if (a < 0 || b < 0 || a >= nx || b >= nz || seen[b * nx + a]) continue;
      if (!free(a, b)) continue;
      seen[b * nx + a] = 1; q.push([a, b]);
    }
  }
  return (x, z) => {
    const i = Math.round((x - WORLD.x1) / step), k = Math.round((z - WORLD.z1) / step);
    for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) if (seen[b * nx + a]) return true;
    return false;
  };
}

test('spawns are free and inside the hallway', () => {
  for (const s of Object.values(SPAWNS)) {
    assert.equal(circleHits(s.x, s.z, R, STATIC_SOLIDS), null);
    assert.equal(roomAt(s.x, s.z).id, 'hallway');
  }
});

test('there are 18 hiding spots spread over all 7 areas', () => {
  assert.equal(SPOTS.length, 18);
  const rooms = new Set(SPOTS.map(s => roomAt(s.x, s.z).id));
  assert.equal(rooms.size, 7);
});

test('every hiding spot exit is walkable, in reach and reachable from spawn', () => {
  const reach = reachableGrid(STATIC_SOLIDS, SPAWNS.hider);
  for (const s of SPOTS) {
    assert.equal(circleHits(s.ex, s.ez, R, STATIC_SOLIDS), null, `exit of ${s.id} is blocked`);
    assert.ok(distToBox(s.ex, s.ez, s.box) <= GAME.REACH_SPOT, `exit of ${s.id} too far from box`);
    assert.ok(reach(s.ex, s.ez), `spot ${s.id} unreachable`);
  }
});

test('every door can be walked through and closing doors never seals a spot off', () => {
  const reach = reachableGrid(STATIC_SOLIDS, SPAWNS.hider);
  for (const d of DOORS) assert.ok(reach(d.cx, d.cz), `door ${d.id} unreachable`);
  // nothing solid overlaps a doorway (otherwise a door could trap someone)
  for (const d of DOORS) for (const f of FURNITURE.filter(f => f.solid)) {
    assert.ok(distToBox(d.cx, d.cz, f) > 0.9, `${f.id} blocks door ${d.id}`);
  }
});

test('walls block sight, open doorways do not', () => {
  // bedroom -> kitchen through two walls
  assert.equal(canSee(6, 5, 26, 5, STATIC_OCCLUDERS), false);
  // hallway straight line
  assert.equal(canSee(3, 10.75, 26, 10.75, STATIC_OCCLUDERS), true);
  // hallway looking into bedroom through the open bedroom door
  assert.equal(canSee(5.8, 11, 5.8, 6, STATIC_OCCLUDERS), true);
  // same, with the door closed
  const closed = new Set(['d_bed']);
  const occ = STATIC_OCCLUDERS.concat(DOORS.filter(d => closed.has(d.id)));
  assert.equal(canSee(5.8, 11, 5.8, 6, occ), false);
});

test('moving into a wall is stopped, closed doors block movement', () => {
  const p = moveCircle(5.8, 10.5, 0, -3, R, solidsFor(new Set(['d_bed'])));
  assert.ok(p.z > 9.1, 'closed door should stop the player');
  const q = moveCircle(5.8, 10.5, 0, -3, R, solidsFor(new Set()));
  assert.ok(q.z < 8, 'open door should let the player through');
  const w = moveCircle(2, 10.5, 0, -3, R, STATIC_SOLIDS);
  assert.ok(w.z > 9.1, 'wall must stop the player');
});
