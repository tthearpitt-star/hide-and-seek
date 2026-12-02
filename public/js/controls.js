// Input: floating virtual joystick + action buttons (touch), WASD/mouse (desktop).

export class Controls {
  constructor({ canvas, joyZone, joyBase, joyKnob, btnInteract, btnHide, btnSprint, btnJump, onInteract, onHide, onJump, onCamera, onZoom }) {
    this.move = { x: 0, y: 0 };
    this.keys = new Set();
    this.touchSprint = false;
    this.enabled = false;
    this.joy = { id: null, ox: 0, oy: 0 };
    this.cam = { id: null, x: 0, y: 0 };
    this.joyBase = joyBase; this.joyKnob = joyKnob;
    this.R = 52;
    const cb = { onInteract, onHide, onJump, onCamera, onZoom };
    this.cb = cb;

    // ---------- joystick (floating: appears where the thumb lands)
    joyZone.addEventListener('pointerdown', e => {
      if (!this.enabled || this.joy.id !== null) return;
      e.preventDefault();
      this.joy.id = e.pointerId;
      joyZone.setPointerCapture?.(e.pointerId);
      const zr = joyZone.getBoundingClientRect();
      const half = joyBase.offsetWidth / 2;
      const x = Math.max(zr.left + half + 8, Math.min(zr.right - half - 8, e.clientX));
      const y = Math.max(zr.top + half + 8, Math.min(zr.bottom - half - 8, e.clientY));
      joyBase.style.left = `${x - zr.left - half}px`;
      joyBase.style.bottom = `${zr.bottom - y - half}px`;
      joyBase.classList.remove('idle');
      this.joy.ox = x; this.joy.oy = y;
      this.updateJoy(e.clientX, e.clientY);
    });
    const joyMove = e => { if (e.pointerId === this.joy.id) { e.preventDefault(); this.updateJoy(e.clientX, e.clientY); } };
    const joyEnd = e => {
      if (e.pointerId !== this.joy.id) return;
      this.joy.id = null;
      this.move.x = this.move.y = 0;
      joyKnob.style.transform = '';
      joyBase.style.left = ''; joyBase.style.bottom = '';
      joyBase.classList.add('idle');
    };
    joyZone.addEventListener('pointermove', joyMove);
    joyZone.addEventListener('pointerup', joyEnd);
    joyZone.addEventListener('pointercancel', joyEnd);
    joyZone.addEventListener('lostpointercapture', joyEnd);

    // ---------- camera drag (anywhere on the 3D view)
    canvas.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (this.cam.id !== null && e.pointerType !== 'mouse') return;
      this.cam.id = e.pointerId; this.cam.x = e.clientX; this.cam.y = e.clientY;
      canvas.setPointerCapture?.(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      if (e.pointerId !== this.cam.id) return;
      const dx = e.clientX - this.cam.x, dy = e.clientY - this.cam.y;
      this.cam.x = e.clientX; this.cam.y = e.clientY;
      const k = e.pointerType === 'mouse' ? 0.0055 : 0.008;
      cb.onCamera?.(-dx * k, dy * k * 0.7);
    });
    const camEnd = e => { if (e.pointerId === this.cam.id) this.cam.id = null; };
    canvas.addEventListener('pointerup', camEnd);
    canvas.addEventListener('pointercancel', camEnd);
    canvas.addEventListener('lostpointercapture', camEnd);
    canvas.addEventListener('wheel', e => { if (this.enabled) { e.preventDefault(); cb.onZoom?.(Math.sign(e.deltaY) * 0.5); } }, { passive: false });
    for (const el of [canvas, document.body]) el.addEventListener('contextmenu', e => e.preventDefault());

    // ---------- buttons fire on press (no 300ms click delay)
    const press = (btn, fn, holdFlag) => {
      btn.addEventListener('pointerdown', e => {
        e.preventDefault(); e.stopPropagation();
        if (!this.enabled || btn.disabled) return;
        btn.classList.add('pressed');
        if (holdFlag) this[holdFlag] = true;
        fn?.();
      });
      const up = () => { btn.classList.remove('pressed'); if (holdFlag) this[holdFlag] = false; };
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('pointerleave', up);
    };
    press(btnInteract, () => cb.onInteract?.());
    press(btnHide, () => cb.onHide?.());
    press(btnJump, () => cb.onJump?.());
    press(btnSprint, null, 'touchSprint');

    // ---------- keyboard
    window.addEventListener('keydown', e => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!this.enabled) return;
      if (e.repeat) { this.keys.add(k); return; }
      this.keys.add(k);
      if (k === 'e' || k === 'enter') cb.onInteract?.();
      else if (k === 'q' || k === 'f' || k === 'h') cb.onHide?.();
      else if (k === ' ') cb.onJump?.();
    });
    window.addEventListener('keyup', e => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.move.x = this.move.y = 0; this.touchSprint = false; });
  }

  updateJoy(cx, cy) {
    let dx = cx - this.joy.ox, dy = cy - this.joy.oy;
    const d = Math.hypot(dx, dy);
    if (d > this.R) { dx = dx / d * this.R; dy = dy / d * this.R; }
    this.joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    // small dead zone, then full range
    const m = Math.min(1, d / this.R);
    const eff = m < 0.12 ? 0 : (m - 0.12) / 0.88;
    const len = Math.hypot(dx, dy) || 1;
    this.move.x = dx / len * eff;
    this.move.y = -dy / len * eff;
  }

  setEnabled(on) {
    this.enabled = on;
    if (!on) { this.move.x = this.move.y = 0; this.keys.clear(); this.touchSprint = false; this.joy.id = null; this.cam.id = null; this.joyKnob.style.transform = ''; }
  }

  // Returns {x, y} with x = strafe right, y = forward, length <= 1
  getMove() {
    let x = this.move.x, y = this.move.y;
    const K = this.keys;
    const kx = (K.has('d') || K.has('arrowright') ? 1 : 0) - (K.has('a') || K.has('arrowleft') ? 1 : 0);
    const ky = (K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0);
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    return { x, y };
  }

  get sprint() { return this.touchSprint || this.keys.has('shift'); }
}
