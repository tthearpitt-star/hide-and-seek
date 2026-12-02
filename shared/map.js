// The house map + pure geometry helpers.
// Shared by the authoritative server (validation, line-of-sight) and the client (rendering, prediction).
// Coordinates are metres on the ground plane: x to the right (east), z downwards (south).

import { GAME } from './constants.js';

export const WALL_T = 0.3;     // wall thickness
export const WALL_H = 2.7;     // wall height (visual)
export const FENCE_H = 1.1;

export const ROOMS = [
  { id: 'bedroom',  name: 'Bedroom',     x1: 0,  z1: 0,    x2: 12, z2: 9,    floor: 'wood',     floorColor: '#e7b98a', wallColor: '#c9b6f2' },
  { id: 'bathroom', name: 'Bathroom',    x1: 12, z1: 0,    x2: 19, z2: 9,    floor: 'tile',     floorColor: '#d8f1f5', wallColor: '#9fdcea' },
  { id: 'kitchen',  name: 'Kitchen',     x1: 19, z1: 0,    x2: 32, z2: 9,    floor: 'checker',  floorColor: '#fff5e1', wallColor: '#ffd98a' },
  { id: 'hallway',  name: 'Hallway',     x1: 0,  z1: 9,    x2: 32, z2: 12.5, floor: 'wood',     floorColor: '#d9a173', wallColor: '#f6e7cf' },
  { id: 'living',   name: 'Living Room', x1: 0,  z1: 12.5, x2: 18, z2: 24,   floor: 'wood',     floorColor: '#d69b6c', wallColor: '#ffc2c2' },
  { id: 'garage',   name: 'Garage',      x1: 18, z1: 12.5, x2: 32, z2: 24,   floor: 'concrete', floorColor: '#b9bec6', wallColor: '#a9c4d9' },
  { id: 'garden',   name: 'Garden',      x1: -6, z1: 24,   x2: 38, z2: 38,   floor: 'grass',    floorColor: '#8fd16a', wallColor: '#ffffff', outdoor: true },
];

// Doors sit in gaps of walls. axis 'h' = in a wall running along x at z=at; 'v' = wall along z at x=at.
export const DOORS = [
  { id: 'd_bed',  axis: 'h', at: 9,    from: 5,    to: 6.6 },
  { id: 'd_bath', axis: 'h', at: 9,    from: 14.7, to: 16.3 },
  { id: 'd_kit',  axis: 'h', at: 9,    from: 24.5, to: 26.1 },
  { id: 'd_liv',  axis: 'h', at: 12.5, from: 7.5,  to: 9.1 },
  { id: 'd_gar',  axis: 'h', at: 12.5, from: 22,   to: 23.6 },
  { id: 'd_back', axis: 'h', at: 24,   from: 3,    to: 4.6 },
  { id: 'd_ens',  axis: 'v', at: 12,   from: 3,    to: 4.6 },
  { id: 'd_lg',   axis: 'v', at: 18,   from: 18,   to: 19.6 },
];
// Openings with no door (the big garage door).
const OPENINGS = [{ axis: 'h', at: 24, from: 23, to: 28 }];

const WALL_LINES = [
  { axis: 'h', at: 0,    from: 0,  to: 32, outer: true },
  { axis: 'h', at: 9,    from: 0,  to: 32 },
  { axis: 'h', at: 12.5, from: 0,  to: 32 },
  { axis: 'h', at: 24,   from: 0,  to: 32, outer: true },
  { axis: 'v', at: 0,    from: 0,  to: 24, outer: true },
  { axis: 'v', at: 32,   from: 0,  to: 24, outer: true },
  { axis: 'v', at: 12,   from: 0,  to: 9 },
  { axis: 'v', at: 19,   from: 0,  to: 9 },
  { axis: 'v', at: 18,   from: 12.5, to: 24 },
];

const FENCE_LINES = [
  { axis: 'h', at: 38, from: -6, to: 38 },
  { axis: 'v', at: -6, from: 24, to: 38 },
  { axis: 'v', at: 38, from: 24, to: 38 },
  { axis: 'h', at: 24, from: -6, to: 0 },
  { axis: 'h', at: 24, from: 32, to: 38 },
];

// Furniture. w = size along x, d = size along z, h = height.
// solid: blocks movement. occ: tall enough to block line of sight. front: side a player uses (n/s/e/w).
// spot: makes it a designated hiding spot with that label.
export const FURNITURE = [
  // Bedroom
  { id: 'bed',       type: 'bed',       x: 2.4,  z: 1.75, w: 2.4, d: 3.2, h: 0.65, solid: true, front: 'e', spot: 'Under the Bed' },
  { id: 'nightstand',type: 'nightstand',x: 4.2,  z: 0.5,  w: 0.7, d: 0.6, h: 0.6,  solid: true },
  { id: 'wardrobe',  type: 'wardrobe',  x: 10.6, z: 0.65, w: 2.0, d: 1.0, h: 2.3,  solid: true, occ: true, front: 's', spot: 'Wardrobe' },
  { id: 'dresser',   type: 'dresser',   x: 7.4,  z: 0.45, w: 1.6, d: 0.6, h: 1.0,  solid: true },
  { id: 'desk',      type: 'desk',      x: 0.75, z: 6.4,  w: 0.9, d: 1.8, h: 0.75, solid: true, front: 'e' },
  { id: 'toychest',  type: 'toychest',  x: 11.1, z: 8.2,  w: 1.2, d: 0.8, h: 0.8,  solid: true, front: 'w', spot: 'Toy Chest' },
  { id: 'rug_bed',   type: 'rug',       x: 6.5,  z: 4.6,  w: 3.6, d: 2.6, h: 0.02, color: '#ff9fc0' },
  { id: 'plant_bed', type: 'plant',     x: 11.4, z: 5.6,  w: 0.6, d: 0.6, h: 1.2,  solid: true },

  // Bathroom
  { id: 'bathtub',   type: 'bathtub',   x: 18.0, z: 1.75, w: 1.65, d: 3.2, h: 0.7, solid: true, front: 'w', spot: 'Bathtub' },
  { id: 'toilet',    type: 'toilet',    x: 13.0, z: 0.55, w: 0.6, d: 0.75, h: 0.8, solid: true },
  { id: 'sink',      type: 'sink',      x: 15.0, z: 0.45, w: 1.0, d: 0.55, h: 0.9, solid: true },
  { id: 'washer',    type: 'washer',    x: 18.4, z: 7.0,  w: 0.75, d: 0.75, h: 0.95, solid: true },
  { id: 'towels',    type: 'shelf',     x: 18.55,z: 4.6,  w: 0.45, d: 1.2, h: 1.8, solid: true, occ: true, front: 'w' },
  { id: 'laundry',   type: 'laundry',   x: 12.7, z: 7.9,  w: 0.9, d: 0.9, h: 0.95, solid: true, front: 'e', spot: 'Laundry Basket' },
  { id: 'rug_bath',  type: 'rug',       x: 15.4, z: 4.2,  w: 1.8, d: 1.2, h: 0.02, color: '#7fd3e8' },

  // Kitchen
  { id: 'counter',   type: 'counter',   x: 24.9, z: 0.5,  w: 9.8, d: 0.7, h: 0.95, solid: true, front: 's' },
  { id: 'fridge',    type: 'fridge',    x: 31.25,z: 0.65, w: 1.0, d: 1.0, h: 2.1,  solid: true, occ: true, front: 's' },
  { id: 'pantry',    type: 'pantry',    x: 31.35,z: 5.0,  w: 0.9, d: 1.8, h: 2.3,  solid: true, occ: true, front: 'w', spot: 'Pantry' },
  { id: 'island',    type: 'island',    x: 25.0, z: 4.2,  w: 3.2, d: 1.2, h: 0.95, solid: true },
  { id: 'table',     type: 'kitchentable', x: 21.6, z: 6.4, w: 2.0, d: 1.3, h: 0.78, solid: true, front: 's', spot: 'Under the Table' },
  { id: 'chair_k1',  type: 'chair',     x: 20.2, z: 6.4,  w: 0.5, d: 0.5, h: 0.9,  solid: true, front: 'e' },
  { id: 'chair_k2',  type: 'chair',     x: 23.0, z: 6.4,  w: 0.5, d: 0.5, h: 0.9,  solid: true, front: 'w' },
  { id: 'plant_kit', type: 'plant',     x: 19.6, z: 8.4,  w: 0.6, d: 0.6, h: 1.1,  solid: true },

  // Hallway
  { id: 'closet',    type: 'closet',    x: 31.35,z: 10.75,w: 0.9, d: 2.4, h: 2.3,  solid: true, occ: true, front: 'w', spot: 'Coat Closet' },
  { id: 'console',   type: 'console',   x: 2.2,  z: 9.45, w: 1.6, d: 0.5, h: 0.8,  solid: true },
  { id: 'shoerack',  type: 'shoerack',  x: 0.45, z: 10.75,w: 0.5, d: 1.6, h: 0.6,  solid: true },
  { id: 'clock',     type: 'clock',     x: 19.0, z: 9.45, w: 0.6, d: 0.45, h: 2.2, solid: true, occ: true, front: 's' },
  { id: 'plant_hall',type: 'plant',     x: 12.6, z: 12.0, w: 0.6, d: 0.6, h: 1.3,  solid: true },
  { id: 'rug_hall',  type: 'rug',       x: 16,   z: 10.75,w: 22,  d: 1.4, h: 0.02, color: '#e0636f' },

  // Living room
  { id: 'tvstand',   type: 'tvstand',   x: 12.0, z: 12.95,w: 2.4, d: 0.6, h: 0.55, solid: true, front: 's' },
  { id: 'sofa',      type: 'sofa',      x: 12.0, z: 17.2, w: 3.4, d: 1.1, h: 0.9,  solid: true, front: 'n' },
  { id: 'coffee',    type: 'coffeetable', x: 12.0, z: 15.0, w: 1.5, d: 0.8, h: 0.42, solid: true },
  { id: 'armchair',  type: 'armchair',  x: 15.6, z: 15.2, w: 1.1, d: 1.1, h: 0.9,  solid: true, front: 'w' },
  { id: 'bookshelf', type: 'bookshelf', x: 0.45, z: 16.5, w: 0.6, d: 2.6, h: 2.2,  solid: true, occ: true, front: 'e' },
  { id: 'piano',     type: 'piano',     x: 3.0,  z: 13.05,w: 2.0, d: 0.7, h: 1.3,  solid: true, occ: true, front: 's' },
  { id: 'curtains',  type: 'curtains',  x: 12.0, z: 23.65,w: 2.2, d: 0.4, h: 2.4,  solid: true, occ: true, front: 'n', spot: 'Behind the Curtains' },
  { id: 'cupboard',  type: 'cupboard',  x: 17.4, z: 13.4, w: 0.9, d: 1.3, h: 1.9,  solid: true, occ: true, front: 'w', spot: 'Cupboard' },
  { id: 'teepee',    type: 'teepee',    x: 3.0,  z: 21.0, w: 1.6, d: 1.6, h: 1.8,  solid: true, occ: true, front: 'e', spot: 'Play Tent' },
  { id: 'plant_liv', type: 'plant',     x: 1.0,  z: 23.2, w: 0.7, d: 0.7, h: 1.4,  solid: true },
  { id: 'rug_liv',   type: 'rug',       x: 12.0, z: 16.0, w: 4.6, d: 3.4, h: 0.02, color: '#ffd166' },

  // Garage
  { id: 'car',       type: 'car',       x: 26.5, z: 17.0, w: 2.2, d: 4.2, h: 1.45, solid: true, occ: true, front: 's', spot: 'Inside the Car' },
  { id: 'shelves',   type: 'shelf',     x: 31.4, z: 15.0, w: 0.8, d: 3.0, h: 2.2,  solid: true, occ: true, front: 'w' },
  { id: 'workbench', type: 'workbench', x: 31.3, z: 20.5, w: 0.9, d: 2.4, h: 0.95, solid: true, front: 'w' },
  { id: 'boxes',     type: 'boxes',     x: 19.4, z: 14.2, w: 1.6, d: 1.6, h: 1.5,  solid: true, occ: true, front: 'e', spot: 'Cardboard Boxes' },
  { id: 'locker',    type: 'locker',    x: 18.65,z: 22.6, w: 0.9, d: 1.0, h: 2.1,  solid: true, occ: true, front: 'e', spot: 'Tool Locker' },

  // Garden
  { id: 'tree1',     type: 'tree',      x: -2.5, z: 31.0, w: 1.2, d: 1.2, h: 4.5,  solid: true, occ: true },
  { id: 'tree2',     type: 'tree',      x: 35.0, z: 35.5, w: 1.2, d: 1.2, h: 4.0,  solid: true, occ: true },
  { id: 'tree3',     type: 'tree',      x: 9.0,  z: 27.8, w: 1.0, d: 1.0, h: 3.6,  solid: true, occ: true },
  { id: 'doghouse',  type: 'doghouse',  x: 8.0,  z: 35.2, w: 1.6, d: 1.6, h: 1.5,  solid: true, occ: true, front: 'n', spot: 'Doghouse' },
  { id: 'bush1',     type: 'bush',      x: 15.0, z: 30.5, w: 2.0, d: 2.0, h: 1.6,  solid: true, occ: true, front: 'n', spot: 'Big Bush' },
  { id: 'bush2',     type: 'bush',      x: 29.5, z: 34.0, w: 2.4, d: 1.6, h: 1.6,  solid: true, occ: true, front: 'n', spot: 'Hedge Bush' },
  { id: 'shed',      type: 'shed',      x: 34.8, z: 28.2, w: 2.8, d: 2.6, h: 2.4,  solid: true, occ: true, front: 'w', spot: 'Garden Shed' },
  { id: 'hedge',     type: 'hedge',     x: 24.0, z: 29.0, w: 4.0, d: 0.8, h: 1.5,  solid: true, occ: true },
  { id: 'pond',      type: 'pond',      x: 21.0, z: 34.0, w: 4.0, d: 2.4, h: 0.1,  solid: true },
  { id: 'trampoline',type: 'trampoline',x: 1.5,  z: 34.5, w: 2.6, d: 2.6, h: 0.6,  solid: true },
];

export const SPAWNS = {
  hider:  { x: 10.0, z: 10.75, rot: Math.PI / 2 },
  seeker: { x: 16.0, z: 10.75, rot: -Math.PI / 2 },
};

// ---------------------------------------------------------------- derived data
const FRONT = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

function lineToBoxes(line, thickness, kind, gaps, extend) {
  const out = [];
  const segs = [];
  let start = line.from;
  const sorted = gaps.filter(g => g.axis === line.axis && g.at === line.at && g.from >= line.from && g.to <= line.to)
    .sort((a, b) => a.from - b.from);
  for (const g of sorted) { if (g.from > start) segs.push([start, g.from, start === line.from, false]); start = g.to; }
  if (start < line.to) segs.push([start, line.to, start === line.from, true]);
  else if (!sorted.length) segs.push([line.from, line.to, true, true]);
  for (const [a0, b0, extA, extB] of segs) {
    const a = a0 - (extend && extA ? thickness / 2 : 0);
    const b = b0 + (extend && extB ? thickness / 2 : 0);
    if (line.axis === 'h') out.push({ x1: a, x2: b, z1: line.at - thickness / 2, z2: line.at + thickness / 2, kind, outer: !!line.outer });
    else out.push({ x1: line.at - thickness / 2, x2: line.at + thickness / 2, z1: a, z2: b, kind, outer: !!line.outer });
  }
  return out;
}

export const WALLS = WALL_LINES.flatMap(l => lineToBoxes(l, WALL_T, 'wall', [...DOORS, ...OPENINGS], true));
export const FENCES = FENCE_LINES.flatMap(l => lineToBoxes(l, 0.16, 'fence', [], true));

for (const f of FURNITURE) {
  f.x1 = f.x - f.w / 2; f.x2 = f.x + f.w / 2; f.z1 = f.z - f.d / 2; f.z2 = f.z + f.d / 2;
  f.kind = 'furniture';
}

export const SPOTS = FURNITURE.filter(f => f.spot).map(f => {
  const [fx, fz] = FRONT[f.front || 's'];
  const ext = fx !== 0 ? f.w / 2 : f.d / 2;
  const off = ext + GAME.PLAYER_RADIUS + 0.35;
  return { id: f.id, label: f.spot, fid: f.id, x: f.x, z: f.z, ex: +(f.x + fx * off).toFixed(2), ez: +(f.z + fz * off).toFixed(2), box: f };
});
export const SPOT_BY_ID = Object.fromEntries(SPOTS.map(s => [s.id, s]));

for (const d of DOORS) {
  const mid = (d.from + d.to) / 2;
  d.cx = d.axis === 'h' ? mid : d.at;
  d.cz = d.axis === 'h' ? d.at : mid;
  d.width = d.to - d.from;
  // AABB when closed
  if (d.axis === 'h') Object.assign(d, { x1: d.from, x2: d.to, z1: d.at - 0.09, z2: d.at + 0.09 });
  else Object.assign(d, { x1: d.at - 0.09, x2: d.at + 0.09, z1: d.from, z2: d.to });
  d.kind = 'door';
}
export const DOOR_BY_ID = Object.fromEntries(DOORS.map(d => [d.id, d]));

export const STATIC_SOLIDS = [...WALLS, ...FENCES, ...FURNITURE.filter(f => f.solid)];
export const STATIC_OCCLUDERS = [...WALLS, ...FURNITURE.filter(f => f.occ)];
// Things that block the third-person camera (walls and tall furniture)
export const CAMERA_BLOCKERS = [...WALLS];

export const WORLD = { x1: -6, z1: 0, x2: 38, z2: 38 };

// ---------------------------------------------------------------- helpers
export function roomAt(x, z) {
  for (const r of ROOMS) if (x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) return r;
  return null;
}

export function distToBox(x, z, b) {
  const cx = Math.max(b.x1, Math.min(x, b.x2));
  const cz = Math.max(b.z1, Math.min(z, b.z2));
  return Math.hypot(x - cx, z - cz);
}

export function solidsFor(closedDoorIds) {
  if (!closedDoorIds || closedDoorIds.size === 0) return STATIC_SOLIDS;
  const extra = [];
  for (const id of closedDoorIds) { const d = DOOR_BY_ID[id]; if (d) extra.push(d); }
  return STATIC_SOLIDS.concat(extra);
}

export function occludersFor(closedDoorIds) {
  if (!closedDoorIds || closedDoorIds.size === 0) return STATIC_OCCLUDERS;
  const extra = [];
  for (const id of closedDoorIds) { const d = DOOR_BY_ID[id]; if (d) extra.push(d); }
  return STATIC_OCCLUDERS.concat(extra);
}

export function circleHits(x, z, r, solids) {
  for (const b of solids) {
    if (x + r <= b.x1 || x - r >= b.x2 || z + r <= b.z1 || z - r >= b.z2) continue;
    if (distToBox(x, z, b) < r) return b;
  }
  return null;
}

// Push a circle out of all boxes it overlaps (a few relaxation passes).
export function resolveCircle(x, z, r, solids) {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const b of solids) {
      if (x + r <= b.x1 || x - r >= b.x2 || z + r <= b.z1 || z - r >= b.z2) continue;
      const cx = Math.max(b.x1, Math.min(x, b.x2));
      const cz = Math.max(b.z1, Math.min(z, b.z2));
      let dx = x - cx, dz = z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist >= r) continue;
      if (dist > 1e-6) {
        const push = r - dist;
        x += (dx / dist) * push; z += (dz / dist) * push;
      } else {
        // Centre is inside the box: push out along the shortest axis
        const left = x - b.x1, right = b.x2 - x, up = z - b.z1, down = b.z2 - z;
        const m = Math.min(left, right, up, down);
        if (m === left) x = b.x1 - r; else if (m === right) x = b.x2 + r;
        else if (m === up) z = b.z1 - r; else z = b.z2 + r;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z };
}

// Move with sub-stepping so fast movement can't tunnel through thin walls.
export function moveCircle(x, z, dx, dz, r, solids) {
  const len = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(len / 0.12));
  for (let i = 0; i < steps; i++) {
    const p = resolveCircle(x + dx / steps, z + dz / steps, r, solids);
    x = p.x; z = p.z;
  }
  x = Math.max(WORLD.x1 + r, Math.min(WORLD.x2 - r, x));
  z = Math.max(WORLD.z1 + r, Math.min(WORLD.z2 - r, z));
  return { x, z };
}

// Is the straight path between two points free of solids for a circle of radius r? (sampled)
export function pathClear(x1, z1, x2, z2, r, solids) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const steps = Math.max(1, Math.ceil(len / 0.08));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    if (circleHits(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t, r, solids)) return false;
  }
  return true;
}

// Segment vs AABB (slab method). Returns entry t in [0,1] or -1.
export function segBox(x1, z1, x2, z2, b) {
  const dx = x2 - x1, dz = z2 - z1;
  let tmin = 0, tmax = 1;
  if (Math.abs(dx) < 1e-9) { if (x1 <= b.x1 || x1 >= b.x2) return -1; }
  else {
    let t1 = (b.x1 - x1) / dx, t2 = (b.x2 - x1) / dx;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  if (Math.abs(dz) < 1e-9) { if (z1 <= b.z1 || z1 >= b.z2) return -1; }
  else {
    let t1 = (b.z1 - z1) / dz, t2 = (b.z2 - z1) / dz;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    if (tmin > tmax) return -1;
  }
  return tmin;
}

export function lineOfSight(x1, z1, x2, z2, occluders) {
  for (const b of occluders) if (segBox(x1, z1, x2, z2, b) >= 0) return false;
  return true;
}

// Can an observer at (ox,oz) see a body at (tx,tz)? Tests the centre and both "shoulders".
export function canSee(ox, oz, tx, tz, occluders, maxDist = GAME.VIEW_DIST) {
  const dx = tx - ox, dz = tz - oz;
  const dist = Math.hypot(dx, dz);
  if (dist > maxDist) return false;
  if (dist < 0.01) return true;
  const px = -dz / dist * 0.28, pz = dx / dist * 0.28;
  return lineOfSight(ox, oz, tx, tz, occluders) ||
    lineOfSight(ox, oz, tx + px, tz + pz, occluders) ||
    lineOfSight(ox, oz, tx - px, tz - pz, occluders);
}

// Distance along a ray until it hits a blocker (used by the camera).
export function rayDistance(x1, z1, x2, z2, blockers) {
  let best = 1;
  for (const b of blockers) {
    const t = segBox(x1, z1, x2, z2, b);
    if (t >= 0 && t < best) best = t;
  }
  return best;
}

export function doorBlockedByPlayer(door, positions, r) {
  for (const p of positions) if (p && distToBox(p.x, p.z, door) < r + 0.05) return true;
  return false;
}
