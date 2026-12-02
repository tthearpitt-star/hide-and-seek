// Cute low-poly animal characters built from primitives, with simple procedural animation.
import * as THREE from 'three';
import { AVATARS } from '/shared/constants.js';

let gradientMap = null;
export function toonGradient() {
  if (!gradientMap) {
    gradientMap = new THREE.DataTexture(new Uint8Array([110, 175, 230, 255]), 4, 1, THREE.RedFormat);
    gradientMap.minFilter = gradientMap.magFilter = THREE.NearestFilter;
    gradientMap.generateMipmaps = false;
    gradientMap.needsUpdate = true;
  }
  return gradientMap;
}

const GEO = {
  sphere: new THREE.SphereGeometry(1, 20, 14),
  capsule: new THREE.CapsuleGeometry(1, 1, 6, 14),
  cone: new THREE.ConeGeometry(1, 1, 14),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
  torus: new THREE.TorusGeometry(1, 0.2, 8, 20),
  disc: new THREE.CircleGeometry(1, 24),
};

let shadowTex = null;
function blobShadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grd.addColorStop(0, 'rgba(40,20,60,0.55)'); grd.addColorStop(1, 'rgba(40,20,60,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

export function textSprite(text, { size = 48, color = '#3b2a4d', bg = 'rgba(255,255,255,0.92)', pad = 14, scale = 0.0085, font = '800' } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const f = `${font} ${size}px ui-rounded, "Nunito", "Segoe UI", system-ui, sans-serif`;
  g.font = f;
  const w = Math.ceil(g.measureText(text).width) + pad * 2;
  const h = size + pad * 1.4;
  c.width = w; c.height = h;
  g.font = f;
  if (bg) {
    g.fillStyle = bg;
    const r = h / 2;
    g.beginPath(); g.moveTo(r, 0); g.lineTo(w - r, 0); g.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(r, h); g.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); g.fill();
  }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const s = new THREE.Sprite(mat);
  s.scale.set(w * scale, h * scale, 1);
  s.renderOrder = 10;
  return s;
}

export class Character {
  constructor(avatarId, { name = '', showName = false } = {}) {
    this.def = AVATARS.find(a => a.id === avatarId) || AVATARS[0];
    this.group = new THREE.Group();
    this.rig = new THREE.Group();
    this.group.add(this.rig);
    this.mats = [];
    this.phase = 0;
    this.time = Math.random() * 10;
    this.jumpT = -1;
    this.opacity = 1;
    this.targetOpacity = 1;
    this.facing = 0;
    this.targetFacing = 0;
    this.pose = 'normal';   // normal | counting | celebrate | caught | search
    this.poseT = 0;
    this.moving = 0;        // 0 idle, 1 walk, 2 run
    this.emoteSprite = null;
    this.build();
    this.setName(name, showName);
  }

  mat(color, opts = {}) {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient(), ...opts });
    this.mats.push(m);
    return m;
  }

  part(geo, mat, x, y, z, sx, sy, sz, parent = this.rig) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    m.castShadow = true;
    parent.add(m);
    return m;
  }

  build() {
    const d = this.def;
    const body = this.mat(d.body), belly = this.mat(d.belly), accent = this.mat(d.accent);
    const dark = this.mat('#2a1d35'), white = this.mat('#ffffff'), cheek = this.mat('#ff8fb0');
    const S = GEO.sphere;

    // feet
    this.feet = [-1, 1].map(s => this.part(S, d.id === 'panda' ? accent : body, s * 0.15, 0.07, 0.04, 0.13, 0.08, 0.17));
    // body + belly
    this.part(GEO.capsule, body, 0, 0.5, 0, 0.3, 0.28, 0.28);
    this.part(S, belly, 0, 0.46, 0.17, 0.21, 0.24, 0.12);
    // head
    this.head = new THREE.Group(); this.head.position.y = 1.1; this.rig.add(this.head);
    const H = this.head;
    this.part(S, body, 0, 0, 0, 0.36, 0.33, 0.34, H);
    // face
    if (d.id === 'panda') [-1, 1].forEach(s => this.part(S, accent, s * 0.13, 0.04, 0.27, 0.09, 0.11, 0.06, H));
    if (d.id === 'fox' || d.id === 'cat') this.part(S, belly, 0, -0.08, 0.24, 0.17, 0.12, 0.1, H);
    if (d.id !== 'frog') {
      this.eyes = [-1, 1].map(s => {
        const e = this.part(S, dark, s * 0.13, 0.04, 0.3, 0.055, 0.065, 0.04, H);
        this.part(S, white, s * 0.115, 0.07, 0.335, 0.018, 0.018, 0.01, H);
        return e;
      });
    } else {
      this.eyes = [-1, 1].map(s => {
        this.part(S, body, s * 0.15, 0.27, 0.12, 0.13, 0.13, 0.13, H);
        this.part(S, white, s * 0.15, 0.29, 0.2, 0.09, 0.09, 0.06, H);
        const e = this.part(S, dark, s * 0.15, 0.29, 0.245, 0.045, 0.055, 0.03, H);
        return e;
      });
    }
    [-1, 1].forEach(s => this.part(S, cheek, s * 0.22, -0.07, 0.25, 0.06, 0.035, 0.03, H));
    this.part(S, dark, 0, -0.04, 0.33, 0.028, 0.02, 0.02, H); // nose
    this.part(S, dark, 0, -0.11, 0.315, 0.04, 0.012, 0.015, H); // smile
    // ears
    if (d.id === 'bunny') [-1, 1].forEach(s => {
      const e = this.part(GEO.capsule, body, s * 0.13, 0.42, -0.03, 0.07, 0.24, 0.05, H); e.rotation.z = -s * 0.18;
      const i = this.part(GEO.capsule, cheek, s * 0.13, 0.42, 0.0, 0.035, 0.18, 0.03, H); i.rotation.z = -s * 0.18;
    });
    if (d.id === 'bear' || d.id === 'panda') [-1, 1].forEach(s => {
      this.part(S, d.id === 'panda' ? accent : body, s * 0.25, 0.27, -0.03, 0.11, 0.11, 0.07, H);
      if (d.id === 'bear') this.part(S, belly, s * 0.25, 0.27, 0.0, 0.06, 0.06, 0.05, H);
    });
    if (d.id === 'cat' || d.id === 'fox') [-1, 1].forEach(s => {
      const e = this.part(GEO.cone, d.id === 'fox' ? accent : body, s * 0.2, 0.33, -0.02, 0.11, 0.24, 0.07, H); e.rotation.z = -s * 0.35;
      const i = this.part(GEO.cone, d.id === 'fox' ? white : cheek, s * 0.2, 0.31, 0.02, 0.06, 0.15, 0.04, H); i.rotation.z = -s * 0.35;
    });
    // arms
    this.arms = [-1, 1].map(s => {
      const pivot = new THREE.Group(); pivot.position.set(s * 0.3, 0.72, 0); this.rig.add(pivot);
      const a = this.part(GEO.capsule, d.id === 'panda' ? accent : body, 0, -0.16, 0, 0.075, 0.14, 0.075, pivot);
      void a;
      return pivot;
    });
    // tail
    if (d.id === 'bunny') this.part(S, white, 0, 0.32, -0.3, 0.1, 0.1, 0.1);
    if (d.id === 'bear' || d.id === 'panda') this.part(S, d.id === 'panda' ? accent : body, 0, 0.3, -0.29, 0.07, 0.07, 0.07);
    if (d.id === 'fox') {
      const t = this.part(S, accent, 0, 0.35, -0.42, 0.13, 0.13, 0.28); t.rotation.x = -0.6;
      this.part(S, white, 0, 0.5, -0.62, 0.07, 0.07, 0.08);
    }
    if (d.id === 'cat') { const t = this.part(GEO.capsule, body, 0, 0.55, -0.33, 0.045, 0.3, 0.045); t.rotation.x = -0.5; }

    // magnifying glass (seeker prop), held in the right hand
    this.glass = new THREE.Group();
    const gold = this.mat('#ffc83d');
    const rim = this.part(GEO.torus, gold, 0, 0, 0, 0.11, 0.11, 0.11, this.glass);
    rim.rotation.y = Math.PI / 2;
    const lens = new THREE.Mesh(GEO.disc, new THREE.MeshBasicMaterial({ color: '#bfe9ff', transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    lens.material.userData.base = 0.55;
    this.mats.push(lens.material);
    lens.scale.setScalar(0.1); lens.rotation.y = Math.PI / 2; this.glass.add(lens);
    const handle = this.part(GEO.cyl, this.mat('#8a5530'), 0, -0.17, 0, 0.022, 0.14, 0.022, this.glass);
    void handle;
    this.glass.position.set(0.04, -0.36, 0.08);
    this.arms[1].add(this.glass);
    this.glass.visible = false;

    // blob shadow
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobShadowTexture(), transparent: true, depthWrite: false }));
    this.mats.push(sh.material);
    sh.rotation.x = -Math.PI / 2; sh.position.y = 0.015; sh.scale.set(0.95, 0.95, 1);
    this.shadow = sh;
    this.group.add(sh);
  }

  setName(name, show) {
    if (this.tag) { this.group.remove(this.tag); this.tag.material.map.dispose(); this.tag.material.dispose(); this.tag = null; }
    if (show && name) {
      this.tag = textSprite(`${this.def.emoji} ${name}`, { size: 40, scale: 0.0075 });
      this.tag.position.y = 1.9;
      this.group.add(this.tag);
    }
  }

  setRole(role) { this.glass.visible = role === 'seeker'; }

  emote(e) {
    if (this.emoteSprite) { this.group.remove(this.emoteSprite); this.emoteSprite.material.map.dispose(); }
    const s = textSprite(e, { size: 72, bg: 'rgba(255,255,255,0.95)', scale: 0.009, pad: 12 });
    s.position.y = 2.35;
    s.userData.t = 0;
    this.emoteSprite = s;
    this.group.add(s);
  }

  jump() { if (this.jumpT < 0) this.jumpT = 0; }

  setFacing(rot, instant = false) { this.targetFacing = rot; if (instant) this.facing = rot; }

  setOpacity(target, instant = false) { this.targetOpacity = target; if (instant) this.applyOpacity(target); }

  applyOpacity(a) {
    this.opacity = a;
    for (const m of this.mats) {
      const base = m.userData.base ?? 1;
      m.transparent = a < 0.999 || base < 1 || !!m.map;
      m.opacity = base * a;
    }
    this.group.visible = a > 0.01;
  }

  update(dt) {
    this.time += dt;
    // fade
    if (Math.abs(this.opacity - this.targetOpacity) > 0.001) {
      const k = 1 - Math.exp(-dt * 10);
      let a = this.opacity + (this.targetOpacity - this.opacity) * k;
      if (Math.abs(a - this.targetOpacity) < 0.01) a = this.targetOpacity;
      this.applyOpacity(a);
    }
    // facing (shortest angle)
    let diff = this.targetFacing - this.facing;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.facing += diff * (1 - Math.exp(-dt * 14));
    this.group.rotation.y = this.facing;

    const rig = this.rig;
    const mv = this.moving;
    const speed = mv === 2 ? 15 : mv === 1 ? 10 : 0;
    if (mv) this.phase += dt * speed;
    const sw = Math.sin(this.phase);
    let y = 0, lean = 0;
    const armX = [0, 0], armZ = [0.12, -0.12];
    if (mv) {
      y = Math.abs(Math.cos(this.phase)) * (mv === 2 ? 0.07 : 0.045);
      lean = mv === 2 ? 0.14 : 0.05;
      this.feet[0].position.z = 0.04 + sw * 0.13;
      this.feet[1].position.z = 0.04 - sw * 0.13;
      this.feet[0].position.y = 0.07 + Math.max(0, sw) * 0.06;
      this.feet[1].position.y = 0.07 + Math.max(0, -sw) * 0.06;
      armX[0] = -sw * 0.7; armX[1] = sw * 0.7;
    } else {
      this.feet[0].position.set(-0.15, 0.07, 0.04);
      this.feet[1].position.set(0.15, 0.07, 0.04);
      y = Math.sin(this.time * 2.2) * 0.008;
    }
    this.head.rotation.set(0, 0, 0);

    switch (this.pose) {
      case 'counting':
        armX[0] = armX[1] = -2.5; armZ[0] = 0.55; armZ[1] = -0.55;
        this.head.rotation.x = 0.25 + Math.sin(this.time * 3) * 0.05;
        this.head.rotation.z = Math.sin(this.time * 1.5) * 0.08;
        break;
      case 'celebrate':
        y = Math.abs(Math.sin(this.time * 6)) * 0.35;
        armX[0] = armX[1] = -2.8 + Math.sin(this.time * 12) * 0.2; armZ[0] = -0.3; armZ[1] = 0.3;
        break;
      case 'caught':
        this.head.rotation.z = Math.sin(this.time * 8) * 0.25;
        armX[0] = armX[1] = -1.2; armZ[0] = -0.6; armZ[1] = 0.6;
        rig.rotation.y = Math.sin(this.time * 4) * 0.4;
        break;
      case 'search':
        armX[0] = -1.4 + Math.sin(this.time * 18) * 0.5; armX[1] = -1.4 - Math.sin(this.time * 18) * 0.5;
        lean = 0.35;
        break;
      default:
        rig.rotation.y = 0;
    }
    if (this.pose !== 'caught') rig.rotation.y = 0;

    // jump arc
    if (this.jumpT >= 0) {
      this.jumpT += dt / 0.55;
      if (this.jumpT >= 1) this.jumpT = -1;
      else { const t = this.jumpT; y += 4 * 0.55 * t * (1 - t); armX[0] = armX[1] = -2.4; }
    }
    rig.position.y = y;
    rig.rotation.x = lean;
    this.arms[0].rotation.set(armX[0], 0, armZ[0]);
    this.arms[1].rotation.set(armX[1], 0, armZ[1]);
    this.shadow.scale.setScalar(0.95 - Math.min(0.4, y * 0.6));

    if (this.emoteSprite) {
      const s = this.emoteSprite; s.userData.t += dt;
      const t = s.userData.t;
      s.position.y = 2.35 + Math.min(0.3, t * 0.6);
      const pop = t < 0.2 ? t / 0.2 : 1;
      s.material.opacity = t > 2.2 ? Math.max(0, 1 - (t - 2.2) / 0.5) : 1;
      s.scale.set(s.material.map.image.width * 0.009 * pop, s.material.map.image.height * 0.009 * pop, 1);
      if (t > 2.7) { this.group.remove(s); s.material.map.dispose(); s.material.dispose(); this.emoteSprite = null; }
    }
  }

  dispose() {
    this.group.traverse(o => { if (o.material && o.material.map) o.material.map.dispose(); });
    for (const m of this.mats) m.dispose();
  }
}
