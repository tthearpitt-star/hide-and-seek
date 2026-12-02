// Three.js scene: the cartoon house (batched into a handful of draw calls), doors, hiding spots,
// characters, effects and the third-person camera.
import * as THREE from 'three';
import {
  ROOMS, WALLS, FENCES, FURNITURE, DOORS, WALL_H, FENCE_H, WALL_T, roomAt, rayDistance,
} from '/shared/map.js';
import { Character, toonGradient, textSprite } from './character.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
const _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

const PRIM = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  sphere: new THREE.SphereGeometry(0.5, 12, 9).toNonIndexed(),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 16).toNonIndexed(),
  cone: new THREE.ConeGeometry(0.5, 1, 12).toNonIndexed(),
  cone4: new THREE.ConeGeometry(0.5, 1, 4).toNonIndexed(),
  ico: new THREE.IcosahedronGeometry(0.5, 1).toNonIndexed(),
  taper: new THREE.CylinderGeometry(0.5, 0.36, 1, 12).toNonIndexed(),
};

function shade(hex, l) { return '#' + _c.set(hex).offsetHSL(0, 0, l).getHexString(); }

// Collects transformed primitives and merges them into one vertex-coloured mesh.
class Batch {
  constructor() { this.parts = []; this.count = 0; }
  push(geo, matrix, color) { this.parts.push([geo, matrix.clone(), color]); this.count += geo.attributes.position.count; }
  build(material) {
    const pos = new Float32Array(this.count * 3), nor = new Float32Array(this.count * 3), col = new Float32Array(this.count * 3);
    let o = 0;
    for (const [geo, m, color] of this.parts) {
      _n.getNormalMatrix(m);
      _c.set(color);
      const P = geo.attributes.position, N = geo.attributes.normal;
      for (let i = 0; i < P.count; i++, o++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos[o * 3] = _v.x; pos[o * 3 + 1] = _v.y; pos[o * 3 + 2] = _v.z;
        _v.fromBufferAttribute(N, i).applyMatrix3(_n).normalize();
        nor[o * 3] = _v.x; nor[o * 3 + 1] = _v.y; nor[o * 3 + 2] = _v.z;
        col[o * 3] = _c.r; col[o * 3 + 1] = _c.g; col[o * 3 + 2] = _c.b;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, material);
  }
}

const ANG = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
// Local frame of a furniture item: +z is its front, W along local x, D along local z.
function frame(f, local = false) {
  const side = f.front === 'e' || f.front === 'w';
  const base = new THREE.Matrix4().makeRotationY(ANG[f.front || 's']);
  if (!local) base.setPosition(f.x, 0, f.z);
  return { W: side ? f.d : f.w, D: side ? f.w : f.d, H: f.h, base };
}
const WORLD_FRAME = { base: new THREE.Matrix4() };

function put(B, F, prim, x, y, z, sx, sy, sz, color, rx = 0, ry = 0, rz = 0) {
  _q.setFromEuler(_e.set(rx, ry, rz));
  _m.compose(_v.set(x, y, z), _q, _s.set(sx, sy, sz));
  B.push(PRIM[prim], F.base.clone().multiply(_m), color);
}
// box placed by its bottom
function bx(B, F, x, y0, z, w, h, d, color, ry = 0) { put(B, F, 'box', x, y0 + h / 2, z, w, h, d, color, 0, ry, 0); }

// ------------------------------------------------------------------ furniture builders
const BOOK_COLORS = ['#ff6f91', '#ffc75f', '#845ec2', '#4d8076', '#00c9a7', '#ff9671', '#4b9fe1', '#f9f871'];
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

function furnitureBuilder(B, F, f) {
  const { W, D, H } = F;
  const wood = '#c98b5a', woodD = '#a86f45', white = '#fbf7f2';
  switch (f.type) {
    case 'bed': {
      bx(B, F, 0, 0.16, 0, W, 0.24, D, wood);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, F, sx * (W / 2 - 0.08), 0, sz * (D / 2 - 0.08), 0.12, 0.2, 0.12, woodD);
      bx(B, F, 0, 0.4, 0, W - 0.08, 0.2, D - 0.08, white);
      bx(B, F, -W / 2 + W * 0.33, 0.56, 0, W * 0.66, 0.07, D + 0.02, '#ff9fc0');
      bx(B, F, -W / 2 + W * 0.33, 0.2, D / 2 - 0.005, W * 0.66, 0.42, 0.03, '#ff9fc0');
      bx(B, F, -W / 2 + W * 0.33, 0.2, -D / 2 + 0.005, W * 0.66, 0.42, 0.03, '#ff9fc0');
      for (const sz of [-1, 1]) put(B, F, 'sphere', W / 2 - 0.42, 0.68, sz * 0.52, 0.42, 0.18, 0.75, '#ffffff');
      bx(B, F, W / 2 - 0.06, 0, 0, 0.12, 1.15, D, woodD);
      put(B, F, 'sphere', W / 2 - 0.06, 1.15, 0, 0.14, 0.4, D * 0.9, '#c78bd8');
      put(B, F, 'sphere', -W * 0.1, 0.66, 0.3, 0.35, 0.3, 0.3, '#ffd166'); // teddy
      put(B, F, 'sphere', -W * 0.1, 0.86, 0.3, 0.22, 0.22, 0.22, '#ffd166');
      break;
    }
    case 'nightstand':
      bx(B, F, 0, 0, 0, W, H, D, wood); bx(B, F, 0, H * 0.45, D / 2, W * 0.8, 0.18, 0.02, '#e7b98a');
      put(B, F, 'cyl', 0, H + 0.12, 0, 0.12, 0.24, 0.12, '#9b6bff');
      put(B, F, 'taper', 0, H + 0.36, 0, 0.36, 0.24, 0.36, '#fff0a8', Math.PI);
      break;
    case 'wardrobe': {
      bx(B, F, 0, 0, 0, W, H, D, '#b98ae0');
      bx(B, F, 0, H, 0, W + 0.08, 0.08, D + 0.06, '#9b6bff');
      for (const sx of [-1, 1]) {
        bx(B, F, sx * W / 4, 0.12, D / 2, W / 2 - 0.06, H - 0.26, 0.04, '#d5b6f5');
        put(B, F, 'sphere', sx * 0.08, H * 0.5, D / 2 + 0.05, 0.07, 0.07, 0.07, '#ffc83d');
      }
      break;
    }
    case 'dresser':
      bx(B, F, 0, 0, 0, W, H, D, '#ffb3c8');
      for (let i = 0; i < 3; i++) bx(B, F, 0, 0.1 + i * 0.3, D / 2, W - 0.12, 0.24, 0.03, '#ffd6e3');
      put(B, F, 'sphere', 0, H + 0.45, -D / 2 + 0.05, 0.9, 0.9, 0.05, '#bfe7ff');
      bx(B, F, 0.5, H, 0, 0.18, 0.12, 0.18, '#ff6f91');
      break;
    case 'desk':
      bx(B, F, 0, H - 0.06, 0, W, 0.06, D, '#ffd166');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, F, sx * (W / 2 - 0.05), 0, sz * (D / 2 - 0.05), 0.06, H - 0.06, 0.06, '#e0a92c');
      bx(B, F, 0.1, H, -0.05, 0.5, 0.02, 0.36, '#555c6e');
      bx(B, F, 0.1, H, -0.22, 0.5, 0.32, 0.02, '#7bc6ff', );
      put(B, F, 'cyl', -0.55, H + 0.15, -0.2, 0.12, 0.3, 0.12, '#ff6f91');
      break;
    case 'toychest':
      bx(B, F, 0, 0, 0, W, H - 0.1, D, '#ff6f61');
      bx(B, F, 0, H - 0.12, 0, W + 0.06, 0.12, D + 0.06, '#ffd166');
      put(B, F, 'sphere', -0.25, H + 0.12, 0, 0.24, 0.24, 0.24, '#4b9fe1');
      put(B, F, 'sphere', 0.25, H + 0.08, 0.05, 0.16, 0.16, 0.16, '#36cf7c');
      bx(B, F, 0, H * 0.35, D / 2, 0.3, 0.1, 0.02, '#fff');
      break;
    case 'rug':
      bx(B, F, 0, 0.0, 0, W + 0.12, 0.012, D + 0.12, shade(f.color, -0.12));
      bx(B, F, 0, 0.004, 0, W, 0.014, D, f.color);
      break;
    case 'plant':
      put(B, F, 'taper', 0, 0.2, 0, W * 0.75, 0.4, W * 0.75, '#e07a4f');
      put(B, F, 'ico', 0, H * 0.62, 0, W * 1.2, H * 0.6, W * 1.2, '#4cb860');
      put(B, F, 'ico', 0.1, H * 0.88, 0.05, W * 0.8, H * 0.4, W * 0.8, '#62cc74');
      break;
    case 'bathtub':
      bx(B, F, 0, 0, 0, W, H, D, '#ffffff');
      bx(B, F, 0, H - 0.08, 0, W - 0.2, 0.04, D - 0.2, '#8fd8ff');
      put(B, F, 'sphere', 0.3, H, 0.1, 0.16, 0.12, 0.16, '#ffd23f');
      put(B, F, 'sphere', 0.36, H + 0.1, 0.1, 0.1, 0.1, 0.1, '#ffd23f');
      put(B, F, 'cyl', 0, 2.05, D / 2 - 0.05, 0.03, W, 0.03, '#cfd6de', 0, 0, Math.PI / 2);
      for (let i = 0; i < 5; i++) bx(B, F, -W / 2 + 0.15 + i * 0.16, H - 0.05, D / 2 - 0.05 + (i % 2) * 0.03, 0.16, 2.05 - H, 0.03, i % 2 ? '#ffd1e8' : '#ffb3d6');
      break;
    case 'toilet':
      bx(B, F, 0, 0, 0.05, 0.4, 0.4, 0.5, '#ffffff');
      put(B, F, 'cyl', 0, 0.42, 0.08, 0.5, 0.06, 0.55, '#e8f4ff');
      bx(B, F, 0, 0.35, -D / 2 + 0.1, 0.55, 0.45, 0.18, '#ffffff');
      break;
    case 'sink':
      bx(B, F, 0, 0, 0, W, H - 0.08, D, '#9fdcea');
      bx(B, F, 0, H - 0.08, 0, W + 0.04, 0.08, D + 0.04, '#ffffff');
      put(B, F, 'cyl', 0, H, 0.03, 0.45, 0.03, 0.32, '#cfe9f5');
      put(B, F, 'sphere', 0, 1.6, -D / 2 + 0.02, 0.8, 0.9, 0.04, '#d8f3ff');
      break;
    case 'washer':
      bx(B, F, 0, 0, 0, W, H, D, '#f4f7fb');
      put(B, F, 'cyl', 0, H * 0.45, D / 2, 0.46, 0.03, 0.46, '#5b6b80', Math.PI / 2);
      put(B, F, 'cyl', 0, H * 0.45, D / 2 + 0.01, 0.34, 0.03, 0.34, '#9fd5ff', Math.PI / 2);
      break;
    case 'shelf': {
      const c = f.id === 'towels' ? '#ffffff' : '#8d99ae';
      for (const sx of [-1, 1]) bx(B, F, sx * (W / 2 - 0.03), 0, 0, 0.05, H, D, c);
      const n = 4;
      for (let i = 0; i < n; i++) {
        const y = 0.1 + i * (H - 0.15) / (n - 1);
        bx(B, F, 0, y, 0, W, 0.04, D, c);
        if (i < n - 1) for (let k = 0; k < 3; k++) {
          const iw = W * (0.2 + rnd() * 0.15);
          bx(B, F, -W / 2 + 0.15 + k * W * 0.3, y + 0.04, 0, iw, 0.18 + rnd() * 0.15, D * 0.7, f.id === 'towels' ? ['#ff9fc0', '#9fdcea', '#ffd166'][k] : BOOK_COLORS[(i * 3 + k) % 8]);
        }
      }
      break;
    }
    case 'laundry':
      put(B, F, 'taper', 0, H / 2 - 0.05, 0, W, H - 0.1, D, '#d9b38c', Math.PI);
      put(B, F, 'sphere', -0.12, H - 0.05, 0, 0.4, 0.25, 0.4, '#ff9fc0');
      put(B, F, 'sphere', 0.15, H, 0.1, 0.35, 0.22, 0.35, '#7bc6ff');
      put(B, F, 'sphere', 0.05, H + 0.05, -0.15, 0.3, 0.2, 0.3, '#ffd166');
      break;
    case 'counter': {
      bx(B, F, 0, 0, 0, W, H - 0.05, D, '#7fc8a9');
      bx(B, F, 0, H - 0.05, 0, W + 0.04, 0.05, D + 0.04, '#fff8ee');
      for (let i = 0; i < Math.floor(W / 0.7); i++) bx(B, F, -W / 2 + 0.35 + i * 0.7, 0.12, D / 2, 0.6, H - 0.3, 0.02, '#9fdcc3');
      bx(B, F, 1.5, H, 0, 0.7, 0.02, 0.5, '#3b3b48');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(B, F, 'cyl', 1.5 + sx * 0.17, H + 0.025, sz * 0.12, 0.18, 0.01, 0.18, '#ff6b6b');
      bx(B, F, -2, H - 0.02, 0, 0.6, 0.04, 0.42, '#cfe9f5');
      bx(B, F, 0, 1.55, -D / 2 + 0.17, W, 0.7, 0.34, '#7fc8a9');
      for (let i = 0; i < Math.floor(W / 0.7); i++) bx(B, F, -W / 2 + 0.35 + i * 0.7, 1.6, -D / 2 + 0.35, 0.6, 0.6, 0.02, '#9fdcc3');
      put(B, F, 'cyl', -3.5, H + 0.15, 0, 0.18, 0.3, 0.18, '#ff9fc0');
      put(B, F, 'sphere', 3.2, H + 0.1, 0, 0.22, 0.2, 0.22, '#ff6b6b');
      break;
    }
    case 'fridge':
      bx(B, F, 0, 0, 0, W, H, D, '#e8f4ff');
      bx(B, F, 0, H * 0.62, D / 2, W - 0.06, 0.02, 0.02, '#b8cde0');
      bx(B, F, W / 2 - 0.15, H * 0.75, D / 2 + 0.03, 0.04, 0.3, 0.04, '#9aaabb');
      bx(B, F, W / 2 - 0.15, H * 0.35, D / 2 + 0.03, 0.04, 0.4, 0.04, '#9aaabb');
      put(B, F, 'sphere', -0.2, H * 0.8, D / 2 + 0.01, 0.12, 0.12, 0.02, '#ff6f91');
      put(B, F, 'sphere', 0.05, H * 0.72, D / 2 + 0.01, 0.1, 0.1, 0.02, '#ffd166');
      break;
    case 'pantry': case 'closet': case 'cupboard': case 'locker': {
      const col = { pantry: '#ffd98a', closet: '#d6a77a', cupboard: '#ff9fb2', locker: '#5aa0d8' }[f.type];
      bx(B, F, 0, 0, 0, W, H, D, col);
      bx(B, F, 0, H, 0, W + 0.06, 0.06, D + 0.04, shade(col, -0.1));
      const doors = W > 1.2 ? 2 : 1;
      for (let i = 0; i < doors; i++) {
        const dw = W / doors - 0.08, x = -W / 2 + W / doors * (i + 0.5);
        bx(B, F, x, 0.1, D / 2, dw, H - 0.22, 0.03, shade(col, 0.08));
        put(B, F, 'sphere', x + (doors === 1 ? dw / 2 - 0.12 : (i ? -1 : 1) * (dw / 2 - 0.1)), H * 0.5, D / 2 + 0.04, 0.07, 0.07, 0.07, '#ffc83d');
      }
      if (f.type === 'locker') for (let i = 0; i < 3; i++) bx(B, F, 0, H - 0.4 - i * 0.08, D / 2 + 0.02, W * 0.5, 0.03, 0.02, '#2f5f8a');
      break;
    }
    case 'island':
      bx(B, F, 0, 0, 0, W, H - 0.05, D, '#ffb3c8');
      bx(B, F, 0, H - 0.05, 0, W + 0.1, 0.05, D + 0.1, '#fff8ee');
      put(B, F, 'cyl', 0.6, H + 0.06, 0, 0.5, 0.12, 0.5, '#9fdcea');
      put(B, F, 'sphere', 0.5, H + 0.15, 0, 0.16, 0.16, 0.16, '#ff6b6b');
      put(B, F, 'sphere', 0.7, H + 0.15, 0.05, 0.16, 0.16, 0.16, '#ffd23f');
      put(B, F, 'sphere', 0.6, H + 0.16, -0.1, 0.15, 0.15, 0.15, '#7ed67a');
      break;
    case 'kitchentable':
      bx(B, F, 0, H - 0.05, 0, W, 0.05, D, '#e7b98a');
      bx(B, F, 0, 0.02, 0, W + 0.08, H - 0.06, D + 0.08, '#ff8fa3');
      for (let i = 0; i < 6; i++) bx(B, F, -W / 2 + 0.17 + i * (W / 6), 0.03, D / 2 + 0.045, 0.12, H - 0.08, 0.01, '#ffffff');
      put(B, F, 'cyl', 0, H + 0.04, 0, 0.4, 0.08, 0.4, '#ffffff');
      put(B, F, 'sphere', 0, H + 0.12, 0, 0.18, 0.18, 0.18, '#ff9f43');
      break;
    case 'chair':
      bx(B, F, 0, 0.42, 0, W, 0.06, D, '#ffd166');
      bx(B, F, 0, 0.42, -D / 2 + 0.03, W, 0.5, 0.06, '#ffd166');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, F, sx * (W / 2 - 0.04), 0, sz * (D / 2 - 0.04), 0.05, 0.42, 0.05, '#e0a92c');
      break;
    case 'console':
      bx(B, F, 0, H - 0.05, 0, W, 0.05, D, wood);
      for (const sx of [-1, 1]) bx(B, F, sx * (W / 2 - 0.06), 0, 0, 0.06, H - 0.05, D - 0.06, woodD);
      put(B, F, 'taper', 0.4, H + 0.15, 0, 0.18, 0.3, 0.18, '#4b9fe1', Math.PI);
      put(B, F, 'ico', 0.4, H + 0.42, 0, 0.3, 0.3, 0.3, '#ff7aa2');
      bx(B, F, -0.3, H, 0, 0.3, 0.06, 0.2, '#ffd166');
      break;
    case 'shoerack':
      bx(B, F, 0, 0, 0, W, H, D, wood);
      for (let i = 0; i < 4; i++) bx(B, F, 0, H, -D / 2 + 0.25 + i * 0.36, 0.3, 0.1, 0.14, BOOK_COLORS[i]);
      break;
    case 'clock':
      bx(B, F, 0, 0, 0, W, H, D, '#8a5530');
      put(B, F, 'cyl', 0, H - 0.4, D / 2, 0.42, 0.03, 0.42, '#fff8ee', Math.PI / 2);
      bx(B, F, 0, H - 0.42, D / 2 + 0.03, 0.02, 0.16, 0.02, '#2a1d35');
      bx(B, F, 0, 0.4, D / 2, W * 0.5, 0.8, 0.02, '#ffe7a8');
      put(B, F, 'cyl', 0, 0.55, D / 2 + 0.02, 0.18, 0.02, 0.18, '#ffc83d', Math.PI / 2);
      break;
    case 'tvstand':
      bx(B, F, 0, 0, 0, W, H, D, '#5b6b80');
      for (const sx of [-1, 1]) bx(B, F, sx * W / 4, 0.06, D / 2, W / 2 - 0.08, H - 0.12, 0.02, '#7d8ca0');
      bx(B, F, 0, H, 0, 0.4, 0.05, 0.25, '#2a2a33');
      bx(B, F, 0, H + 0.08, -0.05, 1.7, 0.95, 0.06, '#2a2a33');
      bx(B, F, 0, H + 0.13, -0.015, 1.58, 0.84, 0.02, '#5ec8ff');
      put(B, F, 'sphere', -0.3, H + 0.6, 0.0, 0.3, 0.3, 0.02, '#ffd166');
      break;
    case 'sofa': {
      const c = '#7aa7ff', cd = '#5d8cec';
      bx(B, F, 0, 0.05, 0.05, W, 0.4, D - 0.1, cd);
      bx(B, F, 0, 0.45, 0.07, W - 0.5, 0.14, D - 0.35, c);
      bx(B, F, 0, 0.05, -D / 2 + 0.15, W, 0.85, 0.3, cd);
      for (const sx of [-1, 1]) bx(B, F, sx * (W / 2 - 0.13), 0.05, 0.02, 0.26, 0.62, D - 0.05, cd);
      for (const sx of [-1, 1]) put(B, F, 'sphere', sx * 0.6, 0.78, -D / 2 + 0.35, 0.55, 0.5, 0.25, sx < 0 ? '#ffd166' : '#ff9fc0');
      break;
    }
    case 'coffeetable':
      bx(B, F, 0, H - 0.06, 0, W, 0.06, D, '#e7b98a');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, F, sx * (W / 2 - 0.08), 0, sz * (D / 2 - 0.08), 0.06, H - 0.06, 0.06, woodD);
      bx(B, F, -0.3, H, 0, 0.35, 0.05, 0.25, '#ff6f91');
      put(B, F, 'cyl', 0.35, H + 0.06, 0, 0.12, 0.12, 0.12, '#ffffff');
      break;
    case 'armchair': {
      const c = '#ff9fb2', cd = '#f2788f';
      bx(B, F, 0, 0.05, 0.05, W, 0.4, D - 0.1, cd);
      bx(B, F, 0, 0.45, 0.08, W - 0.4, 0.12, D - 0.3, c);
      bx(B, F, 0, 0.05, -D / 2 + 0.14, W, 0.85, 0.28, cd);
      for (const sx of [-1, 1]) bx(B, F, sx * (W / 2 - 0.1), 0.05, 0.02, 0.2, 0.62, D - 0.05, cd);
      break;
    }
    case 'bookshelf': {
      bx(B, F, 0, 0, -D / 2 + 0.03, W, H, 0.06, wood);
      for (const sx of [-1, 1]) bx(B, F, sx * (W / 2 - 0.03), 0, 0, 0.06, H, D, wood);
      for (let i = 0; i < 5; i++) {
        const y = i * (H - 0.06) / 4;
        bx(B, F, 0, y, 0, W, 0.05, D, woodD);
        if (i < 4) {
          let x = -W / 2 + 0.08;
          while (x < W / 2 - 0.15) {
            const bw = 0.07 + rnd() * 0.07, bh = 0.25 + rnd() * 0.18;
            bx(B, F, x + bw / 2, y + 0.05, 0.02, bw, bh, D * 0.75, BOOK_COLORS[Math.floor(rnd() * 8)]);
            x += bw + 0.01;
          }
        }
      }
      break;
    }
    case 'piano':
      bx(B, F, 0, 0, -0.05, W, H, D - 0.1, '#2a2a33');
      bx(B, F, 0, 0.72, D / 2 - 0.12, W - 0.1, 0.05, 0.26, '#ffffff');
      for (let i = 0; i < 14; i++) if (i % 7 !== 2 && i % 7 !== 6) bx(B, F, -W / 2 + 0.2 + i * 0.12, 0.77, D / 2 - 0.17, 0.06, 0.04, 0.14, '#111');
      bx(B, F, 0, 0, D / 2 + 0.35, 0.9, 0.45, 0.35, '#2a2a33');
      put(B, F, 'cyl', -0.6, H + 0.12, -0.1, 0.12, 0.24, 0.12, '#ffd166');
      break;
    case 'curtains': {
      put(B, F, 'cyl', 0, H - 0.05, -0.05, 0.04, W + 0.3, 0.04, '#c9a27a', 0, 0, Math.PI / 2);
      const n = 9;
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + (i + 0.5) * W / n;
        put(B, F, 'cyl', x, (H - 0.1) / 2 + 0.02, (i % 2) * 0.06, W / n * 1.2, H - 0.1, 0.16, i % 2 ? '#ff7aa2' : '#ff8fb0');
      }
      break;
    }
    case 'teepee':
      put(B, F, 'cone4', 0, H / 2, 0, W * 1.25, H, D * 1.25, '#ffd166', 0, Math.PI / 4, 0);
      put(B, F, 'cyl', 0, H * 0.35, 0, W * 0.9, 0.18, D * 0.9, '#ff7aa2');
      bx(B, F, 0, 0, D * 0.38, 0.45, 0.8, 0.12, '#7a4fc7');
      for (const a of [0, 2.1, 4.2]) put(B, F, 'cyl', Math.cos(a) * 0.08, H + 0.15, Math.sin(a) * 0.08, 0.04, 0.4, 0.04, '#8a5530', Math.sin(a) * 0.3, 0, Math.cos(a) * 0.3);
      break;
    case 'car': {
      const c = '#ff5c6c';
      bx(B, F, 0, 0.22, 0, W, 0.6, D, c);
      bx(B, F, 0, 0.82, 0.25, W - 0.24, 0.55, D * 0.5, shade(c, 0.06));
      bx(B, F, 0, 0.88, 0.25, W - 0.2, 0.4, D * 0.46, '#bfe9ff');
      bx(B, F, 0, 0.88, 0.25, W - 0.16, 0.4, 0.06, c);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        put(B, F, 'cyl', sx * (W / 2 - 0.05), 0.3, sz * (D / 2 - 0.75), 0.6, 0.26, 0.6, '#2a2a33', 0, 0, Math.PI / 2);
        put(B, F, 'cyl', sx * (W / 2 + 0.0), 0.3, sz * (D / 2 - 0.75), 0.3, 0.27, 0.3, '#d0d6de', 0, 0, Math.PI / 2);
      }
      for (const sx of [-1, 1]) {
        bx(B, F, sx * (W / 2 - 0.3), 0.55, -D / 2 - 0.01, 0.35, 0.15, 0.04, '#fff3a8');
        bx(B, F, sx * (W / 2 - 0.3), 0.55, D / 2 + 0.01, 0.35, 0.15, 0.04, '#ff3b3b');
      }
      bx(B, F, 0, 0.3, D / 2 + 0.02, W * 0.6, 0.1, 0.04, '#d0d6de');
      break;
    }
    case 'workbench':
      bx(B, F, 0, H - 0.08, 0, W, 0.08, D, '#d9a066');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) bx(B, F, sx * (W / 2 - 0.06), 0, sz * (D / 2 - 0.06), 0.08, H - 0.08, 0.08, '#8d6e4f');
      bx(B, F, 0, 1.2, -D / 2 + 0.03, W * 1.2, 0.9, 0.04, '#c9a27a');
      bx(B, F, -0.2, H, 0.1, 0.35, 0.12, 0.2, '#ff5c6c');
      put(B, F, 'cyl', 0.4, H + 0.1, 0, 0.1, 0.2, 0.1, '#4b9fe1');
      break;
    case 'boxes': {
      const tan = '#d8a86b', tape = '#f2d29b';
      bx(B, F, -0.3, 0, -0.25, 0.9, 0.7, 0.9, tan); bx(B, F, -0.3, 0.7, -0.25, 0.9, 0.02, 0.15, tape);
      bx(B, F, 0.4, 0, 0.3, 0.7, 0.6, 0.8, shade(tan, -0.05));
      bx(B, F, 0.35, 0, -0.45, 0.7, 0.55, 0.6, shade(tan, 0.05));
      bx(B, F, -0.25, 0.72, -0.2, 0.7, 0.6, 0.7, shade(tan, 0.03)); bx(B, F, -0.25, 1.32, -0.2, 0.7, 0.02, 0.12, tape);
      bx(B, F, 0.3, 0.6, 0.2, 0.5, 0.4, 0.5, tan);
      break;
    }
    case 'tree':
      put(B, F, 'taper', 0, 0.9, 0, 0.55, 1.8, 0.55, '#8a5a3c', Math.PI);
      put(B, F, 'ico', 0, H * 0.58, 0, 2.6, 2.0, 2.6, '#4cb860');
      put(B, F, 'ico', 0.4, H * 0.75, 0.3, 1.9, 1.6, 1.9, '#5ccf6f');
      put(B, F, 'ico', -0.3, H * 0.9, -0.2, 1.4, 1.2, 1.4, '#72db82');
      for (let i = 0; i < 5; i++) put(B, F, 'sphere', Math.cos(i * 1.3) * 1.1, H * 0.55 + (i % 2) * 0.5, Math.sin(i * 1.3) * 1.1, 0.16, 0.16, 0.16, '#ff6b6b');
      break;
    case 'doghouse':
      bx(B, F, 0, 0, 0, W, 0.95, D, '#e85d75');
      put(B, F, 'box', -W / 4 - 0.02, 1.13, 0, W * 0.62, 0.08, D + 0.2, '#7a4fc7', 0, 0, 0.55);
      put(B, F, 'box', W / 4 + 0.02, 1.13, 0, W * 0.62, 0.08, D + 0.2, '#7a4fc7', 0, 0, -0.55);
      bx(B, F, 0, 0.95, 0, W - 0.2, 0.3, D - 0.02, '#e85d75');
      put(B, F, 'cyl', 0, 0.42, D / 2 + 0.005, 0.6, 0.02, 0.75, '#3a2030', Math.PI / 2);
      bx(B, F, 0, 0.8, D / 2 + 0.02, 0.5, 0.14, 0.02, '#fff');
      put(B, F, 'cyl', 0.6, 0.06, D / 2 + 0.4, 0.3, 0.1, 0.3, '#4b9fe1');
      break;
    case 'bush':
      for (let i = 0; i < 6; i++) {
        const a = i / 6 * Math.PI * 2;
        put(B, F, 'ico', Math.cos(a) * W * 0.25, H * 0.4 + (i % 2) * 0.2, Math.sin(a) * D * 0.25, W * 0.6, H * 0.75, D * 0.6, i % 2 ? '#4cb860' : '#43a956');
      }
      put(B, F, 'ico', 0, H * 0.7, 0, W * 0.6, H * 0.6, D * 0.6, '#5ccf6f');
      for (let i = 0; i < 7; i++) put(B, F, 'sphere', Math.cos(i * 2.1) * W * 0.4, H * 0.5 + (i % 3) * 0.3, Math.sin(i * 2.1) * D * 0.4, 0.12, 0.12, 0.12, i % 2 ? '#ffd1e8' : '#ffffff');
      break;
    case 'shed':
      bx(B, F, 0, 0, 0, W, H - 0.5, D, '#8ecae6');
      put(B, F, 'box', -W / 4 - 0.05, H - 0.2, 0, W * 0.62, 0.1, D + 0.3, '#ff7a7a', 0, 0, 0.45);
      put(B, F, 'box', W / 4 + 0.05, H - 0.2, 0, W * 0.62, 0.1, D + 0.3, '#ff7a7a', 0, 0, -0.45);
      bx(B, F, 0, H - 0.5, 0, W - 0.3, 0.45, D - 0.02, '#8ecae6');
      bx(B, F, 0, 0, D / 2, 0.9, 1.6, 0.04, '#5a9fc2');
      put(B, F, 'sphere', 0.3, 0.85, D / 2 + 0.04, 0.07, 0.07, 0.07, '#ffc83d');
      bx(B, F, 0, 0, D / 2 + 0.03, 0.04, 1.6, 0.02, '#4a8fb2');
      break;
    case 'hedge':
      bx(B, F, 0, 0, 0, W, H - 0.2, D, '#43a956');
      for (let i = 0; i < 6; i++) put(B, F, 'sphere', -W / 2 + 0.35 + i * (W - 0.7) / 5, H - 0.2, 0, 0.8, 0.5, D, '#4cb860');
      break;
    case 'pond':
      put(B, F, 'cyl', 0, 0.02, 0, W, 0.05, D, '#6ec6ff');
      for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; put(B, F, 'sphere', Math.cos(a) * W * 0.5, 0.06, Math.sin(a) * D * 0.5, 0.45, 0.22, 0.35, '#b7b7c4'); }
      put(B, F, 'cyl', 0.6, 0.05, 0.2, 0.5, 0.02, 0.5, '#5ccf6f'); put(B, F, 'cyl', -0.7, 0.05, -0.3, 0.4, 0.02, 0.4, '#5ccf6f');
      put(B, F, 'sphere', 0.65, 0.1, 0.2, 0.12, 0.08, 0.12, '#ff9fc0');
      break;
    case 'trampoline':
      for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; put(B, F, 'cyl', Math.cos(a) * W * 0.42, H / 2, Math.sin(a) * D * 0.42, 0.06, H, 0.06, '#5b6b80'); }
      put(B, F, 'cyl', 0, H, 0, W, 0.08, D, '#4b9fe1');
      put(B, F, 'cyl', 0, H + 0.01, 0, W * 0.8, 0.08, D * 0.8, '#2a2a33');
      break;
    default:
      bx(B, F, 0, 0, 0, W, H, D, '#cccccc');
  }
}

// Decorative windows on the outer walls and pictures on inner walls
const WINDOWS = [
  { axis: 'h', at: 0, pos: 2.4, w: 1.4 }, { axis: 'h', at: 0, pos: 7.4, w: 1.2 }, { axis: 'h', at: 0, pos: 16.2, w: 1.0 },
  { axis: 'h', at: 0, pos: 24.9, w: 2.2 }, { axis: 'v', at: 0, pos: 4.6, w: 1.4 }, { axis: 'v', at: 0, pos: 20.5, w: 1.6 },
  { axis: 'h', at: 24, pos: 12, w: 1.8 }, { axis: 'h', at: 24, pos: 7.5, w: 1.4 }, { axis: 'v', at: 32, pos: 19.5, w: 1.6 },
  { axis: 'v', at: 32, pos: 7.8, w: 1.0 }, { axis: 'h', at: 24, pos: 30.5, w: 1.2 },
];
const PICTURES = [
  { x: 8.6, z: 8.84, ry: Math.PI, c: '#ff9fc0' }, { x: 9.2, z: 9.16, ry: 0, c: '#7bc6ff' }, { x: 21.5, z: 9.16, ry: 0, c: '#ffd166' },
  { x: 28, z: 12.34, ry: Math.PI, c: '#9b6bff' }, { x: 4, z: 12.34, ry: Math.PI, c: '#36cf7c' }, { x: 0.16, z: 11, ry: Math.PI / 2, c: '#ff6f61' },
  { x: 16.5, z: 23.84, ry: Math.PI, c: '#ffd166' }, { x: 17.84, z: 21, ry: -Math.PI / 2, c: '#7bc6ff' },
];

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    const coarse = matchMedia('(pointer: coarse)').matches;
    this.mobile = coarse || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.maxPixelRatio = this.mobile ? 1.5 : 2;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.maxPixelRatio);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.shadowMap.enabled = !this.mobile;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 220);
    this.cam = { yaw: Math.PI * 0.85, pitch: 0.55, dist: 6.2, tx: 16, ty: 0, tz: 18, orbit: 0, shake: 0 };
    this.characters = new Map();
    this.effects = [];
    this.doorMeshes = new Map();
    this.spotMeshes = new Map();
    this.closedDoors = new Set();
    this.frameTimes = [];
    this.build();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 72 : 60;
    this.camera.updateProjectionMatrix();
  }

  build() {
    const s = this.scene;
    // sky
    const sky = document.createElement('canvas'); sky.width = 2; sky.height = 256;
    const g = sky.getContext('2d');
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#7cc8ff'); grd.addColorStop(0.55, '#bfe6ff'); grd.addColorStop(1, '#ffe3f1');
    g.fillStyle = grd; g.fillRect(0, 0, 2, 256);
    const skyTex = new THREE.CanvasTexture(sky); skyTex.colorSpace = THREE.SRGBColorSpace;
    s.background = skyTex;
    s.fog = new THREE.Fog('#d6efff', 60, 160);

    // lights
    s.add(new THREE.HemisphereLight('#e6f5ff', '#cfa983', 1.25));
    const sun = new THREE.DirectionalLight('#fff3dd', 1.55);
    sun.position.set(34, 40, 6);
    sun.target.position.set(16, 0, 19);
    s.add(sun, sun.target);
    if (this.renderer.shadowMap.enabled) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(2048, 2048);
      Object.assign(sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 5, far: 110 });
      sun.shadow.bias = -0.0008;
      sun.shadow.normalBias = 0.03;
    }
    this.sun = sun;

    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    this.staticMat = mat;
    const B = new Batch();
    const F = WORLD_FRAME;

    // ground
    const groundCanvas = document.createElement('canvas'); groundCanvas.width = groundCanvas.height = 128;
    const gg = groundCanvas.getContext('2d');
    gg.fillStyle = '#8fd16a'; gg.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) { gg.fillStyle = Math.random() < 0.5 ? '#84c862' : '#9ad974'; gg.fillRect(Math.random() * 128, Math.random() * 128, 2, 3); }
    const gt = new THREE.CanvasTexture(groundCanvas); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(60, 60); gt.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshToonMaterial({ map: gt, gradientMap: toonGradient() }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(16, -0.03, 19); ground.receiveShadow = true;
    s.add(ground);

    // floors
    for (const r of ROOMS) {
      if (r.outdoor) continue;
      const w = r.x2 - r.x1, d = r.z2 - r.z1, cx = (r.x1 + r.x2) / 2, cz = (r.z1 + r.z2) / 2;
      put(B, F, 'box', cx, -0.06, cz, w, 0.12, d, shade(r.floorColor, -0.08));
      if (r.floor === 'wood') {
        const n = Math.round(d / 0.45);
        for (let i = 0; i < n; i++) put(B, F, 'box', cx, 0.0, r.z1 + (i + 0.5) * d / n, w, 0.012, d / n - 0.025, shade(r.floorColor, (i % 3 - 1) * 0.03));
      } else if (r.floor === 'tile' || r.floor === 'checker') {
        const t = r.floor === 'tile' ? 0.7 : 1.0;
        const nx = Math.round(w / t), nz = Math.round(d / t);
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
          const col = r.floor === 'checker' ? ((i + k) % 2 ? '#ffc9d6' : r.floorColor) : shade(r.floorColor, ((i + k) % 2) * 0.04);
          put(B, F, 'box', r.x1 + (i + 0.5) * w / nx, 0.0, r.z1 + (k + 0.5) * d / nz, w / nx - 0.04, 0.012, d / nz - 0.04, col);
        }
      } else {
        put(B, F, 'box', cx, 0.0, cz, w, 0.012, d, r.floorColor);
        put(B, F, 'cyl', 25, 0.01, 20, 1.8, 0.01, 1.2, '#a6acb5');
        for (let i = 0; i < 3; i++) put(B, F, 'box', 25 + (i - 1) * 1.6, 0.012, 23.2, 0.2, 0.01, 1.4, '#ffd23f');
      }
    }
    // garden paths & driveway
    for (let i = 0; i < 7; i++) put(B, F, 'cyl', 3.8 + Math.sin(i) * 0.6, 0.0, 25 + i * 1.6, 0.9, 0.06, 0.7, '#d9d4cc');
    put(B, F, 'box', 25.5, -0.01, 31, 5, 0.03, 14, '#c9c4bd');
    for (let i = 0; i < 40; i++) {
      const x = -5 + rnd() * 42, z = 24.8 + rnd() * 12.6;
      if ((x > 22.5 && x < 28.5) || (x > 1 && x < 6.5 && z < 36)) continue;
      put(B, F, 'cyl', x, 0.12, z, 0.03, 0.24, 0.03, '#3f9e45');
      put(B, F, 'sphere', x, 0.27, z, 0.14, 0.1, 0.14, BOOK_COLORS[i % 8]);
    }

    // walls (each face coloured by the room it faces)
    const EXT = '#fff1dc', EXT_BASE = '#e8c9a8', TRIM = '#ffffff';
    const colorAt = (alongX, a, p) => {
      const r = alongX ? roomAt(a, p) : roomAt(p, a);
      return r && !r.outdoor ? r.wallColor : null;
    };
    for (const w of WALLS) {
      const alongX = (w.x2 - w.x1) >= (w.z2 - w.z1);
      const len = alongX ? w.x2 - w.x1 : w.z2 - w.z1;
      const start = alongX ? w.x1 : w.z1;
      const t1 = alongX ? w.z1 : w.x1, t2 = alongX ? w.z2 : w.x2, tm = (t1 + t2) / 2;
      for (const side of [-1, 1]) {
        const a0 = side < 0 ? t1 : tm, a1 = side < 0 ? tm : t2;
        const probe = side < 0 ? t1 - 0.4 : t2 + 0.4;
        const N = Math.max(1, Math.round(len / 0.5)), cl = len / N;
        const cols = [];
        for (let i = 0; i < N; i++) cols.push(colorAt(alongX, start + (i + 0.5) * cl, probe));
        let i0 = 0;
        for (let i = 1; i <= N; i++) {
          if (i < N && cols[i] === cols[i0]) continue;
          const s0 = start + i0 * cl, s1 = start + i * cl, sl = s1 - s0, sc = (s0 + s1) / 2;
          const col = cols[i0] || EXT, base = cols[i0] ? TRIM : EXT_BASE, bh = cols[i0] ? 0.14 : 0.4;
          const tc = (a0 + a1) / 2, th = a1 - a0;
          const faceOff = side < 0 ? a0 - 0.012 : a1 + 0.012;
          if (alongX) {
            put(B, F, 'box', sc, WALL_H / 2, tc, sl, WALL_H, th, col);
            put(B, F, 'box', sc, bh / 2, faceOff + side * 0.0, sl, bh, 0.03, base);
          } else {
            put(B, F, 'box', tc, WALL_H / 2, sc, th, WALL_H, sl, col);
            put(B, F, 'box', faceOff, bh / 2, sc, 0.03, bh, sl, base);
          }
          i0 = i;
        }
      }
      // top trim
      const cx = (w.x1 + w.x2) / 2, cz = (w.z1 + w.z2) / 2;
      put(B, F, 'box', cx, WALL_H + 0.04, cz, w.x2 - w.x1 + 0.04, 0.08, w.z2 - w.z1 + 0.04, TRIM);
    }
    // door headers + frames, garage opening header
    const gaps = [...DOORS.map(d => ({ ...d, top: 2.2 })), { axis: 'h', at: 24, from: 23, to: 28, top: 2.4 }];
    for (const d of gaps) {
      const mid = (d.from + d.to) / 2, len = d.to - d.from, hh = WALL_H - d.top;
      for (const side of [-1, 1]) {
        const probe = d.at + side * (WALL_T / 2 + 0.4);
        const col = colorAt(d.axis === 'h', mid, probe) || EXT;
        const off = d.at + side * WALL_T / 4;
        if (d.axis === 'h') put(B, F, 'box', mid, d.top + hh / 2, off, len, hh, WALL_T / 2, col);
        else put(B, F, 'box', off, d.top + hh / 2, mid, WALL_T / 2, hh, len, col);
      }
      const T = WALL_T + 0.06;
      if (d.axis === 'h') {
        put(B, F, 'box', mid, d.top + 0.05, d.at, len + 0.16, 0.1, T, TRIM);
        for (const e of [d.from, d.to]) put(B, F, 'box', e, d.top / 2, d.at, 0.1, d.top, T, TRIM);
        put(B, F, 'box', mid, WALL_H + 0.04, d.at, len, 0.08, WALL_T + 0.04, TRIM);
      } else {
        put(B, F, 'box', d.at, d.top + 0.05, mid, T, 0.1, len + 0.16, TRIM);
        for (const e of [d.from, d.to]) put(B, F, 'box', d.at, d.top / 2, e, T, d.top, 0.1, TRIM);
        put(B, F, 'box', d.at, WALL_H + 0.04, mid, WALL_T + 0.04, 0.08, len, TRIM);
      }
    }
    // windows
    for (const wdw of WINDOWS) {
      const T = WALL_T + 0.05;
      if (wdw.axis === 'h') {
        put(B, F, 'box', wdw.pos, 1.55, wdw.at, wdw.w + 0.14, 1.2, T, TRIM);
        put(B, F, 'box', wdw.pos, 1.55, wdw.at, wdw.w, 1.04, T + 0.02, '#bfe7ff');
        put(B, F, 'box', wdw.pos, 1.55, wdw.at, 0.06, 1.04, T + 0.03, TRIM);
        put(B, F, 'box', wdw.pos, 1.55, wdw.at, wdw.w, 0.06, T + 0.03, TRIM);
      } else {
        put(B, F, 'box', wdw.at, 1.55, wdw.pos, T, 1.2, wdw.w + 0.14, TRIM);
        put(B, F, 'box', wdw.at, 1.55, wdw.pos, T + 0.02, 1.04, wdw.w, '#bfe7ff');
        put(B, F, 'box', wdw.at, 1.55, wdw.pos, T + 0.03, 1.04, 0.06, TRIM);
        put(B, F, 'box', wdw.at, 1.55, wdw.pos, T + 0.03, 0.06, wdw.w, TRIM);
      }
    }
    for (const p of PICTURES) {
      put(B, F, 'box', p.x, 1.7, p.z, 0.75, 0.6, 0.04, '#ffffff', 0, p.ry, 0);
      _v.set(0, 0, 0.012).applyAxisAngle(new THREE.Vector3(0, 1, 0), p.ry);
      put(B, F, 'box', p.x + _v.x, 1.7, p.z + _v.z, 0.6, 0.45, 0.04, p.c, 0, p.ry, 0);
      put(B, F, 'sphere', p.x + _v.x * 2, 1.68, p.z + _v.z * 2, 0.22, 0.18, 0.03, '#ffffff', 0, p.ry, 0);
    }
    // fence
    for (const fb of FENCES) {
      const alongX = (fb.x2 - fb.x1) >= (fb.z2 - fb.z1);
      const len = alongX ? fb.x2 - fb.x1 : fb.z2 - fb.z1;
      const cx = (fb.x1 + fb.x2) / 2, cz = (fb.z1 + fb.z2) / 2;
      for (const y of [0.45, 0.9]) put(B, F, 'box', cx, y, cz, alongX ? len : 0.08, 0.1, alongX ? 0.08 : len, '#ffffff');
      const n = Math.round(len / 0.5);
      for (let i = 0; i <= n; i++) {
        const t = (alongX ? fb.x1 : fb.z1) + i * len / n;
        put(B, F, 'box', alongX ? t : cx, FENCE_H / 2, alongX ? cz : t, 0.12, FENCE_H, 0.12, '#fffaf3');
        put(B, F, 'cone4', alongX ? t : cx, FENCE_H + 0.06, alongX ? cz : t, 0.17, 0.14, 0.17, '#fffaf3', 0, Math.PI / 4, 0);
      }
    }
    // scenery outside the play area
    for (let i = 0; i < 26; i++) {
      const a = i / 26 * Math.PI * 2, r = 34 + rnd() * 18;
      const x = 16 + Math.cos(a) * r * 1.2, z = 18 + Math.sin(a) * r;
      if (z > -2 && z < 40 && x > -8 && x < 40) continue;
      const h = 3 + rnd() * 3;
      put(B, F, 'taper', x, 0.8, z, 0.6, 1.6, 0.6, '#8a5a3c', Math.PI);
      put(B, F, 'ico', x, 1.6 + h * 0.4, z, h * 0.8, h, h * 0.8, rnd() < 0.5 ? '#4cb860' : '#5ccf6f');
    }
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; put(B, F, 'sphere', 16 + Math.cos(a) * 95, -6, 18 + Math.sin(a) * 85, 60, 22, 40, i % 2 ? '#9ad974' : '#84c862'); }

    // furniture (non-spot pieces go into the static batch)
    for (const f of FURNITURE) {
      if (f.spot) continue;
      furnitureBuilder(B, frame(f), f);
    }
    const house = B.build(mat);
    house.castShadow = house.receiveShadow = true;
    s.add(house);
    this.house = house;

    // hiding spots: one mesh each so they can wiggle
    for (const f of FURNITURE) {
      if (!f.spot) continue;
      const SB = new Batch();
      furnitureBuilder(SB, frame(f, true), f);
      const m = SB.build(mat);
      m.position.set(f.x, 0, f.z);
      m.castShadow = m.receiveShadow = true;
      m.userData = { wiggle: -1, f };
      s.add(m);
      this.spotMeshes.set(f.id, m);
    }

    // doors
    const doorMat = new THREE.MeshToonMaterial({ color: '#fff7ec', gradientMap: toonGradient() });
    const doorTrim = new THREE.MeshToonMaterial({ color: '#f2c6a0', gradientMap: toonGradient() });
    const knobMat = new THREE.MeshToonMaterial({ color: '#ffc83d', gradientMap: toonGradient() });
    for (const d of DOORS) {
      const pivot = new THREE.Group();
      const len = d.to - d.from - 0.08;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(len, 2.12, 0.07), doorMat);
      panel.position.set(0.04 + len / 2, 1.08, 0);
      panel.castShadow = true;
      const inset = new THREE.Mesh(new THREE.BoxGeometry(len * 0.7, 0.7, 0.09), doorTrim);
      inset.position.set(0.04 + len / 2, 1.45, 0);
      const inset2 = inset.clone(); inset2.position.y = 0.6;
      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), knobMat);
      knob.position.set(len - 0.1, 1.0, 0.07);
      const knob2 = knob.clone(); knob2.position.z = -0.07;
      pivot.add(panel, inset, inset2, knob, knob2);
      if (d.axis === 'h') { pivot.position.set(d.from, 0, d.at); pivot.userData.base = 0; }
      else { pivot.position.set(d.at, 0, d.from); pivot.userData.base = -Math.PI / 2; }
      pivot.userData.angle = pivot.userData.base - Math.PI / 2; // open
      pivot.userData.target = pivot.userData.angle;
      pivot.rotation.y = pivot.userData.angle;
      s.add(pivot);
      this.doorMeshes.set(d.id, pivot);
    }

    // interaction highlight: ring + bobbing arrow
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 40), new THREE.MeshBasicMaterial({ color: '#fff27a', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; ring.visible = false; ring.renderOrder = 5;
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 4), new THREE.MeshBasicMaterial({ color: '#ffe066' }));
    arrow.rotation.x = Math.PI; arrow.visible = false;
    s.add(ring, arrow);
    this.ring = ring; this.arrow = arrow;
  }

  // ---------------------------------------------------------------- dynamic state
  setDoors(closedIds, instant = false) {
    this.closedDoors = new Set(closedIds);
    for (const [id, p] of this.doorMeshes) {
      p.userData.target = this.closedDoors.has(id) ? p.userData.base : p.userData.base - Math.PI / 2;
      if (instant) { p.userData.angle = p.userData.target; p.rotation.y = p.userData.angle; }
    }
  }

  wiggle(spotId) { const m = this.spotMeshes.get(spotId); if (m) m.userData.wiggle = 0; }

  setHighlight(target) {
    if (!target) { this.ring.visible = this.arrow.visible = false; this.hl = null; return; }
    this.hl = target;
    this.ring.visible = this.arrow.visible = true;
    this.ring.position.x = this.arrow.position.x = target.x;
    this.ring.position.z = this.arrow.position.z = target.z;
    this.ring.scale.setScalar(target.r);
    this.ring.material.color.set(target.color || '#fff27a');
    this.arrow.material.color.set(target.color || '#ffe066');
    this.arrow.userData.h = target.h || 2;
  }

  addCharacter(pid, avatar, name, showName) {
    this.removeCharacter(pid);
    const c = new Character(avatar, { name, showName });
    c.group.traverse(o => { if (o.isMesh) o.castShadow = true; });
    this.scene.add(c.group);
    this.characters.set(pid, c);
    return c;
  }

  removeCharacter(pid) {
    const c = this.characters.get(pid);
    if (c) { this.scene.remove(c.group); c.dispose(); this.characters.delete(pid); }
  }

  popText(x, y, z, text, color = '#3b2a4d') {
    const s = textSprite(text, { size: 52, color, scale: 0.009 });
    s.position.set(x, y, z);
    this.scene.add(s);
    this.effects.push({ obj: s, t: 0, life: 1.4, kind: 'text', y0: y });
  }

  noiseMarker(x, z, kind) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 32), new THREE.MeshBasicMaterial({ color: kind === 'giggle' ? '#ff5c9a' : '#ffd23f', transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.06, z);
    const label = textSprite(kind === 'giggle' ? '🤭 hehe!' : '❓ rustle', { size: 46, scale: 0.01 });
    label.position.set(x, 2.4, z);
    this.scene.add(ring, label);
    this.effects.push({ obj: ring, t: 0, life: 2.6, kind: 'ring' });
    this.effects.push({ obj: label, t: 0, life: 2.6, kind: 'text', y0: 2.4 });
  }

  // ---------------------------------------------------------------- camera
  cameraBlockers() {
    const extra = [];
    for (const id of this.closedDoors) { const d = DOORS.find(x => x.id === id); if (d) extra.push(d); }
    return extra.length ? WALLS.concat(extra) : WALLS;
  }

  followCamera(dt, x, z, opts = {}) {
    const c = this.cam;
    const k = 1 - Math.exp(-dt * (opts.snap ? 1000 : 9));
    c.tx += (x - c.tx) * k; c.tz += (z - c.tz) * k; c.ty += ((opts.y || 0) - c.ty) * k;
    const dist = opts.dist || c.dist;
    const hd = dist * Math.cos(c.pitch), vd = dist * Math.sin(c.pitch);
    let cx = c.tx + Math.sin(c.yaw) * hd, cz = c.tz + Math.cos(c.yaw) * hd;
    const frac = rayDistance(c.tx, c.tz, cx, cz, this.cameraBlockers());
    let h = hd;
    if (frac < 1) h = Math.max(0.5, hd * frac - 0.35);
    c.h = c.h == null ? h : c.h + (h - c.h) * (1 - Math.exp(-dt * (h < c.h ? 30 : 4)));
    cx = c.tx + Math.sin(c.yaw) * c.h; cz = c.tz + Math.cos(c.yaw) * c.h;
    const cy = 1.0 + c.ty + vd * (0.55 + 0.45 * c.h / hd);
    let sx = 0, sy = 0;
    if (c.shake > 0) { c.shake = Math.max(0, c.shake - dt); sx = (Math.random() - 0.5) * c.shake * 0.4; sy = (Math.random() - 0.5) * c.shake * 0.4; }
    this.camera.position.set(cx + sx, cy + sy, cz);
    this.camera.lookAt(c.tx, 0.9 + c.ty, c.tz);
  }

  orbitCamera(dt) {
    const c = this.cam;
    c.orbit += dt * 0.06;
    const r = 30;
    this.camera.position.set(16 + Math.sin(c.orbit) * r * 1.15, 22, 18 + Math.cos(c.orbit) * r);
    this.camera.lookAt(16, 0, 18);
    c.h = null;
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    for (const p of this.doorMeshes.values()) {
      const u = p.userData;
      if (Math.abs(u.angle - u.target) > 0.001) { u.angle += (u.target - u.angle) * (1 - Math.exp(-dt * 12)); p.rotation.y = u.angle; }
    }
    for (const m of this.spotMeshes.values()) {
      const u = m.userData;
      if (u.wiggle >= 0) {
        u.wiggle += dt;
        const t = u.wiggle, k = Math.max(0, 1 - t / 0.7);
        m.rotation.z = Math.sin(t * 38) * 0.035 * k;
        m.scale.y = 1 + Math.sin(t * 25) * 0.04 * k;
        if (t > 0.7) { u.wiggle = -1; m.rotation.z = 0; m.scale.y = 1; }
      }
    }
    if (this.ring.visible) {
      const t = performance.now() / 1000;
      this.ring.material.opacity = 0.55 + Math.sin(t * 6) * 0.3;
      this.arrow.position.y = (this.arrow.userData.h || 2) + 0.35 + Math.sin(t * 5) * 0.12;
      this.arrow.rotation.y = t * 2;
    }
    for (const c of this.characters.values()) c.update(dt);
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      e.t += dt;
      const a = Math.max(0, 1 - e.t / e.life);
      if (e.kind === 'text') { e.obj.position.y = e.y0 + e.t * 0.6; e.obj.material.opacity = Math.min(1, a * 2); }
      if (e.kind === 'ring') { const s = 0.5 + e.t * 2.2; e.obj.scale.set(s, s, s); e.obj.material.opacity = a; }
      if (e.t >= e.life) {
        this.scene.remove(e.obj);
        if (e.obj.material.map) e.obj.material.map.dispose();
        e.obj.material.dispose(); if (e.obj.geometry && e.kind === 'ring') e.obj.geometry.dispose();
        this.effects.splice(i, 1);
      }
    }
    this.adaptQuality(dt);
  }

  // Lower the resolution if the device can't keep up (keeps phones smooth)
  adaptQuality(dt) {
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (document.hidden) return;
    if (avg > 1 / 40 && this.pixelRatio > 0.75) {
      this.pixelRatio = Math.max(0.75, this.pixelRatio - 0.25);
      this.lowered = true;
      if (this.renderer.shadowMap.enabled && this.pixelRatio < 1.25) { this.renderer.shadowMap.enabled = false; this.sun.castShadow = false; }
      this.renderer.setPixelRatio(this.pixelRatio); this.resize();
    }
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
