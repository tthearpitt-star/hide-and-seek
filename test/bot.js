// Minimal headless player used by the protocol tests.
import WebSocket from 'ws';

export const sleep = ms => new Promise(r => setTimeout(r, ms));

export class Bot {
  constructor(url, name, avatar = 'bunny') {
    this.url = url; this.name = name; this.avatar = avatar;
    this.msgs = []; this.waiters = [];
    this.room = null; this.sid = null; this.pid = null;
    this.x = 0; this.z = 0; this.epoch = 0;
    this.lastSnap = null; this.snaps = []; this.events = []; this.errors = [];
  }

  connect(sid) {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);
      this.ws.on('open', () => this.send({ t: 'hello', sid, name: this.name, avatar: this.avatar }));
      this.ws.on('message', d => this.onMsg(JSON.parse(d.toString())));
      this.ws.on('error', reject);
      this.ws.on('close', () => { this.closed = true; });
      this.waitFor(m => m.t === 'welcome', 3000).then(m => { this.sid = m.sid; this.pid = m.pid; resolve(m); }, reject);
    });
  }

  onMsg(m) {
    this.msgs.push(m);
    if (m.t === 'room') {
      if (!this.room || m.v > this.room.v) this.room = m;
      if (m.you && m.you.e !== this.epoch) { this.epoch = m.you.e; this.x = m.you.x; this.z = m.you.z; }
    } else if (m.t === 'corr') {
      this.epoch = m.e; this.x = m.x; this.z = m.z; this.corrections = (this.corrections || 0) + 1;
    } else if (m.t === 's') {
      this.lastSnap = m; this.snaps.push(m); if (this.snaps.length > 200) this.snaps.shift();
    } else if (m.t === 'ev') this.events.push(m);
    else if (m.t === 'err') this.errors.push(m);
    for (const w of [...this.waiters]) {
      if (w.pred(m)) { this.waiters = this.waiters.filter(x => x !== w); clearTimeout(w.timer); w.resolve(m); }
    }
  }

  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }

  waitFor(pred, timeout = 4000, label = '') {
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      w.timer = setTimeout(() => {
        this.waiters = this.waiters.filter(x => x !== w);
        reject(new Error(`${this.name}: timeout waiting ${label || pred.toString().slice(0, 80)}`));
      }, timeout);
      this.waiters.push(w);
    });
  }

  // Resolves immediately if the latest room state already matches
  waitRoom(pred, timeout = 6000, label = 'room') {
    if (this.room && pred(this.room)) return Promise.resolve(this.room);
    return this.waitFor(m => m.t === 'room' && pred(m), timeout, label);
  }

  waitPhase(phase, timeout = 8000) { return this.room?.phase === phase ? Promise.resolve(this.room) : this.waitFor(m => m.t === 'room' && m.phase === phase, timeout, `phase ${phase}`); }

  get role() { return this.room?.players.find(p => p.pid === this.pid)?.role; }
  get score() { return this.room?.players.find(p => p.pid === this.pid)?.score; }

  move(x, z, a = 'walk') { this.send({ t: 'move', x, z, r: 0, a, e: this.epoch }); }

  async walk(points, speed = 5.0, maxCorrections = 3) {
    const c0 = this.corrections || 0;
    for (const [tx, tz] of points) {
      for (let guard = 0; guard < 400; guard++) {
        if ((this.corrections || 0) - c0 >= maxCorrections) { await sleep(80); return false; }
        const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
        if (d < 0.01) break;
        const step = Math.min(d, speed * 0.05);
        this.x += dx / d * step; this.z += dz / d * step;
        this.move(this.x, this.z, 'run');
        await sleep(50);
      }
    }
    await sleep(80);
    return true;
  }

  close() { try { this.ws.close(); } catch {} }
  kill() { try { this.ws.terminate(); } catch {} }
}
