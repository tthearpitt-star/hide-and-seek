// Authoritative game logic: sessions, rooms, phases, timers, scoring, validation.
// Clients only ever send intents (move to x/z, open door, hide in spot, search spot, catch...).
// Everything that matters - scores, timers, roles, who is found - is decided here.

import crypto from 'node:crypto';
import { GAME, AVATAR_IDS, ERR } from '../shared/constants.js';
import {
  SPAWNS, SPOT_BY_ID, DOOR_BY_ID, solidsFor, occludersFor, canSee, distToBox, pathClear,
  circleHits, doorBlockedByPlayer, roomAt,
} from '../shared/map.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ANIMS = new Set(['idle', 'walk', 'run']);
const EMOTES = new Set(['❤️', '😂', '😱', '😘', '👀', '🙈']);
const R = GAME.PLAYER_RADIUS;

const now = () => Date.now();
const num = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);
const isNum = v => typeof v === 'number' && Number.isFinite(v);

export function cleanName(s) {
  if (typeof s !== 'string') return 'Player';
  // strip control chars and markup-ish characters, collapse whitespace
  const t = s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, GAME.NAME_MAX);
  return t || 'Player';
}

export function timingsFrom(env = process.env, overrides = {}) {
  return {
    COUNTDOWN_MS: num(overrides.COUNTDOWN_MS ?? env.HS_COUNTDOWN_MS, GAME.COUNTDOWN_MS),
    HIDE_MS: num(overrides.HIDE_MS ?? env.HS_HIDE_MS, GAME.HIDE_MS),
    SEEK_MS: num(overrides.SEEK_MS ?? env.HS_SEEK_MS, GAME.SEEK_MS),
    ROUND_END_MS: num(overrides.ROUND_END_MS ?? env.HS_ROUND_END_MS, GAME.ROUND_END_MS),
    RESUME_MS: num(overrides.RESUME_MS ?? env.HS_RESUME_MS, GAME.RESUME_MS),
    GRACE_MS: num(overrides.GRACE_MS ?? env.HS_GRACE_MS, GAME.DISCONNECT_GRACE_MS),
    SESSION_TTL_MS: num(overrides.SESSION_TTL_MS ?? env.HS_SESSION_TTL_MS, 10 * 60 * 1000),
    ROOM_IDLE_MS: num(overrides.ROOM_IDLE_MS ?? env.HS_ROOM_IDLE_MS, 3 * 60 * 60 * 1000),
  };
}

export class GameServer {
  constructor(opts = {}) {
    this.T = timingsFrom(process.env, opts.timings || {});
    this.log = opts.log || (() => {});
    this.sessions = new Map(); // sid -> session
    this.rooms = new Map();    // code -> Room
    this.tickTimer = setInterval(() => this.tick(), 1000 / GAME.TICK_HZ);
    this.sweepTimer = setInterval(() => this.sweep(), opts.sweepMs || 2000);
  }

  stop() { clearInterval(this.tickTimer); clearInterval(this.sweepTimer); }

  stats() {
    return { rooms: this.rooms.size, sessions: this.sessions.size, online: [...this.sessions.values()].filter(s => s.ws).length };
  }

  // ------------------------------------------------------------ connections
  onConnection(ws) {
    ws.isAlive = true;
    ws.session = null;
    ws.bucket = { tokens: 80, last: now(), strikes: 0 };
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      if (!this.rateOk(ws)) return;
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return; }
      if (!msg || typeof msg !== 'object' || typeof msg.t !== 'string') return;
      try { this.handle(ws, msg); } catch (e) { this.log('handler error', e); }
    });
    ws.on('close', () => this.onClose(ws));
    ws.on('error', () => {});
  }

  rateOk(ws) {
    const b = ws.bucket, t = now();
    b.tokens = Math.min(80, b.tokens + (t - b.last) * 0.06); // 60 msgs/s sustained, burst 80
    b.last = t;
    if (b.tokens >= 1) { b.tokens -= 1; return true; }
    if (++b.strikes > 300) { try { ws.close(4008, 'rate'); } catch {} }
    return false;
  }

  send(ws, obj) {
    if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(obj)); } catch {} }
  }

  error(ws, code, extra = {}) { this.send(ws, { t: 'err', code, msg: ERR[code] || code, ...extra }); }

  onClose(ws) {
    const s = ws.session;
    if (!s || s.ws !== ws) return; // replaced by a newer connection
    s.ws = null;
    s.lastSeen = now();
    const room = s.roomCode && this.rooms.get(s.roomCode);
    if (room) room.onDisconnect(s);
  }

  handle(ws, m) {
    if (m.t === 'ping') { this.send(ws, { t: 'pong', c: m.c, s: now() }); return; }
    if (m.t === 'hello') return this.hello(ws, m);
    const s = ws.session;
    if (!s) return this.error(ws, 'NO_SESSION');
    s.lastSeen = now();
    const room = s.roomCode ? this.rooms.get(s.roomCode) : null;
    if (room) room.lastActive = now();
    switch (m.t) {
      case 'profile': {
        s.name = cleanName(m.name);
        if (AVATAR_IDS.includes(m.avatar)) s.avatar = m.avatar;
        this.send(ws, { t: 'profile', name: s.name, avatar: s.avatar });
        if (room) room.onProfile(s);
        return;
      }
      case 'create': return this.createRoom(s);
      case 'join': return this.joinRoom(s, m.code);
      case 'leave': if (room) room.removePlayer(s.pid, 'left'); else this.send(ws, { t: 'left' }); return;
      case 'ready': if (room) room.setReady(s.pid, !!m.v); return;
      case 'move': if (room) room.onMove(s.pid, m); return;
      case 'act': if (room) room.onAction(s.pid, m); return;
      case 'rematch': if (room) room.voteRematch(s.pid, m.v !== false); return;
      case 'emote': if (room) room.onEmote(s.pid, m.e); return;
      case 'sync': if (room) room.sendState(s.pid); return;
      default: return;
    }
  }

  hello(ws, m) {
    let s = typeof m.sid === 'string' ? this.sessions.get(m.sid) : null;
    if (s) {
      if (s.ws && s.ws !== ws) {
        // Same player opened a second connection (reconnect race or duplicate tab): keep only the newest.
        const old = s.ws;
        old.session = null;
        this.send(old, { t: 'kicked', reason: 'replaced' });
        try { old.close(4001, 'replaced'); } catch {}
      }
    } else {
      s = {
        sid: crypto.randomBytes(18).toString('base64url'),
        pid: crypto.randomBytes(5).toString('hex'),
        name: cleanName(m.name),
        avatar: AVATAR_IDS.includes(m.avatar) ? m.avatar : AVATAR_IDS[0],
        ws: null, roomCode: null, lastSeen: now(),
      };
      this.sessions.set(s.sid, s);
    }
    s.ws = ws;
    s.lastSeen = now();
    ws.session = s;
    const room = s.roomCode && this.rooms.get(s.roomCode);
    if (s.roomCode && !room) s.roomCode = null;
    this.send(ws, { t: 'welcome', sid: s.sid, pid: s.pid, name: s.name, avatar: s.avatar, now: now(), room: room ? room.code : null });
    if (room) room.onReconnect(s);
  }

  newCode() {
    for (let i = 0; i < 1000; i++) {
      let c = '';
      for (let k = 0; k < 6; k++) c += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
    throw new Error('no free room codes');
  }

  createRoom(s) {
    this.leaveCurrent(s);
    const room = new Room(this, this.newCode());
    this.rooms.set(room.code, room);
    this.log(`room ${room.code} created by ${s.name}`);
    room.addPlayer(s);
  }

  joinRoom(s, codeRaw) {
    const code = typeof codeRaw === 'string' ? codeRaw.trim().toUpperCase() : '';
    if (!/^[A-Z0-9]{6}$/.test(code)) return this.error(s.ws, 'BAD_CODE');
    const room = this.rooms.get(code);
    if (!room) return this.error(s.ws, 'ROOM_NOT_FOUND');
    if (room.has(s.pid)) return room.sendState(s.pid); // already in it
    if (room.players.length >= GAME.MAX_PLAYERS) return this.error(s.ws, 'ROOM_FULL');
    this.leaveCurrent(s);
    room.addPlayer(s);
  }

  leaveCurrent(s) {
    const room = s.roomCode && this.rooms.get(s.roomCode);
    if (room) room.removePlayer(s.pid, 'left', true);
    s.roomCode = null;
  }

  deleteRoom(room) {
    room.closed = true;
    this.rooms.delete(room.code);
    this.log(`room ${room.code} closed`);
  }

  tick() {
    const t = now();
    for (const room of this.rooms.values()) {
      try { room.tick(t); } catch (e) { this.log('tick error', e); }
    }
  }

  sweep() {
    const t = now();
    for (const room of [...this.rooms.values()]) {
      for (const p of [...room.players]) {
        if (!p.connected && t - p.disconnectedAt > this.T.GRACE_MS) room.removePlayer(p.pid, 'timeout');
      }
      if (!room.closed && room.players.length === 0) this.deleteRoom(room);
      else if (!room.closed && t - room.lastActive > this.T.ROOM_IDLE_MS) {
        for (const p of [...room.players]) room.removePlayer(p.pid, 'idle');
      }
    }
    for (const [sid, s] of this.sessions) {
      if (!s.ws && !s.roomCode && t - s.lastSeen > this.T.SESSION_TTL_MS) this.sessions.delete(sid);
    }
  }
}

// ======================================================================= Room
export class Room {
  constructor(server, code) {
    this.server = server;
    this.T = server.T;
    this.code = code;
    this.players = [];
    this.phase = 'lobby';
    this.endsAt = 0;
    this.pause = null;      // { pid, remaining, since }
    this.resumeAt = 0;      // brief freeze after a reconnection
    this.round = 0;
    this.hiderPid = null;
    this.seekerPid = null;
    this.firstHiderPid = null;
    this.history = [];
    this.result = null;
    this.champion = null;
    this.closedDoors = new Set();
    this.rematch = new Set();
    this.giggles = new Set();
    this.version = 0;
    this.notice = null;
    this.lastActive = now();
    this.closed = false;
  }

  has(pid) { return this.players.some(p => p.pid === pid); }
  get(pid) { return this.players.find(p => p.pid === pid); }
  other(pid) { return this.players.find(p => p.pid !== pid); }
  roleOf(pid) { return pid === this.hiderPid ? 'hider' : pid === this.seekerPid ? 'seeker' : null; }
  inPlay() { return this.phase === 'hiding' || this.phase === 'seeking'; }
  frozen(t = now()) { return !!this.pause || t < this.resumeAt; }

  addPlayer(s) {
    const p = {
      pid: s.pid, session: s, name: s.name, avatar: s.avatar, connected: true, disconnectedAt: 0,
      ready: false, score: 0,
      x: SPAWNS.hider.x, z: SPAWNS.hider.z, rot: 0, anim: 'idle', hiddenIn: null, epoch: 1,
      budget: 1, lastMoveAt: now(), busyUntil: 0, cool: {}, seeUntil: 0, sees: false,
    };
    this.players.push(p);
    s.roomCode = this.code;
    this.notice = null;
    this.broadcast();
  }

  removePlayer(pid, reason, silentToLeaver = false) {
    const p = this.get(pid);
    if (!p) return;
    this.players = this.players.filter(q => q !== p);
    if (p.session.roomCode === this.code) p.session.roomCode = null;
    if (!silentToLeaver) this.server.send(p.session.ws, { t: 'left', reason });
    this.server.log(`room ${this.code}: ${p.name} removed (${reason})`);
    if (this.players.length === 0) { this.server.deleteRoom(this); return; }
    const why = reason === 'left' ? 'left the room' : 'lost connection';
    this.resetToLobby(`${p.name} ${why}`);
  }

  resetToLobby(notice) {
    this.phase = 'lobby';
    this.endsAt = 0; this.pause = null; this.resumeAt = 0;
    this.round = 0; this.hiderPid = this.seekerPid = null;
    this.history = []; this.result = null; this.champion = null;
    this.closedDoors.clear(); this.rematch.clear();
    for (const p of this.players) { p.ready = false; p.score = 0; p.hiddenIn = null; }
    this.notice = notice || null;
    this.broadcast();
  }

  onProfile(s) {
    const p = this.get(s.pid);
    if (!p) return;
    p.name = s.name; p.avatar = s.avatar;
    this.broadcast();
  }

  onDisconnect(s) {
    const p = this.get(s.pid);
    if (!p) return;
    p.connected = false;
    p.disconnectedAt = now();
    p.ready = false;
    this.rematch.delete(p.pid);
    if (['countdown', 'hiding', 'seeking', 'roundEnd'].includes(this.phase) && !this.pause) {
      const t = now();
      // remaining time is measured from max(now, resumeAt) so a pending resume freeze isn't lost
      const base = Math.max(t, this.resumeAt);
      this.pause = { pid: p.pid, remaining: Math.max(0, this.endsAt - base), since: t };
      this.resumeAt = 0;
    }
    this.broadcast();
  }

  onReconnect(s) {
    const p = this.get(s.pid);
    if (!p) { s.roomCode = null; return; }
    p.connected = true;
    p.disconnectedAt = 0;
    p.name = s.name; p.avatar = s.avatar;
    p.epoch++; // client must re-sync its position from the server
    p.budget = 1; p.lastMoveAt = now();
    if (this.pause && this.players.every(q => q.connected)) {
      const t = now();
      this.resumeAt = t + this.T.RESUME_MS;
      this.endsAt = this.resumeAt + this.pause.remaining;
      this.pause = null;
    }
    this.notice = null;
    this.broadcast();
  }

  setReady(pid, v) {
    const p = this.get(pid);
    if (!p || this.phase !== 'lobby') return;
    p.ready = v;
    this.broadcast();
    if (this.players.length === 2 && this.players.every(q => q.ready && q.connected)) this.startMatch();
  }

  voteRematch(pid, v) {
    if (this.phase !== 'matchEnd' || !this.has(pid)) return;
    if (v) this.rematch.add(pid); else this.rematch.delete(pid);
    this.broadcast();
    if (this.players.length === 2 && this.players.every(q => this.rematch.has(q.pid) && q.connected)) this.startMatch();
  }

  startMatch() {
    this.round = 0;
    this.history = [];
    this.result = null;
    this.champion = null;
    this.rematch.clear();
    this.notice = null;
    for (const p of this.players) { p.score = 0; p.ready = false; }
    this.firstHiderPid = this.players[crypto.randomInt(2)].pid;
    this.startRound();
  }

  startRound() {
    this.round++;
    const first = this.firstHiderPid;
    const other = this.other(first)?.pid;
    this.hiderPid = this.round % 2 === 1 ? first : other;
    this.seekerPid = this.round % 2 === 1 ? other : first;
    this.closedDoors.clear();
    this.giggles.clear();
    this.result = null;
    for (const p of this.players) {
      const sp = p.pid === this.hiderPid ? SPAWNS.hider : SPAWNS.seeker;
      Object.assign(p, { x: sp.x, z: sp.z, rot: sp.rot, anim: 'idle', hiddenIn: null, busyUntil: 0, budget: 1, lastMoveAt: now(), seeUntil: 0, sees: false, cool: {} });
      p.epoch++;
    }
    this.setPhase('countdown', this.T.COUNTDOWN_MS);
  }

  setPhase(phase, duration) {
    this.phase = phase;
    this.endsAt = duration ? now() + duration : 0;
    this.broadcast();
  }

  endRound(winnerPid, reason, extra = {}) {
    if (!this.inPlay()) return;
    const hider = this.get(this.hiderPid), seeker = this.get(this.seekerPid);
    const winner = this.get(winnerPid);
    winner.score++;
    const spot = hider.hiddenIn ? SPOT_BY_ID[hider.hiddenIn] : null;
    // Pop the hider out so both players see where they were
    if (hider.hiddenIn) {
      hider.x = spot.ex; hider.z = spot.ez; hider.hiddenIn = null; hider.epoch++;
    }
    const elapsed = this.phase === 'seeking' ? Math.max(0, this.T.SEEK_MS - Math.max(0, this.endsAt - now())) : 0;
    this.result = {
      round: this.round, winner: winnerPid, reason, hider: this.hiderPid, seeker: this.seekerPid,
      spot: extra.spot || (spot && spot.label) || null,
      room: roomAt(hider.x, hider.z)?.name || null,
      seekMs: elapsed,
      scores: Object.fromEntries(this.players.map(p => [p.pid, p.score])),
    };
    this.history.push(this.result);
    if (winner.score >= GAME.WIN_SCORE) this.champion = winnerPid;
    this.server.log(`room ${this.code}: round ${this.round} -> ${winner.name} (${reason})`);
    void seeker;
    this.setPhase('roundEnd', this.T.ROUND_END_MS);
  }

  advance() {
    switch (this.phase) {
      case 'countdown': return this.setPhase('hiding', this.T.HIDE_MS);
      case 'hiding': {
        this.setPhase('seeking', this.T.SEEK_MS);
        for (const p of this.players) this.server.send(p.session.ws, { t: 'ev', k: 'seekStart' });
        return;
      }
      case 'seeking': return this.endRound(this.hiderPid, 'survived');
      case 'roundEnd':
        if (this.champion) { this.phase = 'matchEnd'; this.endsAt = 0; this.broadcast(); return; }
        return this.startRound();
      default: return;
    }
  }

  // -------------------------------------------------------------- movement
  correct(p) {
    p.epoch++;
    p.budget = 0.5;
    this.server.send(p.session.ws, { t: 'corr', x: p.x, z: p.z, e: p.epoch });
  }

  onMove(pid, m) {
    const p = this.get(pid);
    const t = now();
    if (!p || !this.inPlay() || this.frozen(t)) return;
    if (m.e !== p.epoch) return; // stale packet from before a teleport/correction
    if (!isNum(m.x) || !isNum(m.z)) return;
    if (p.hiddenIn) return;
    const role = this.roleOf(pid);
    if (role === 'seeker' && this.phase === 'hiding') {
      if (Math.hypot(m.x - p.x, m.z - p.z) > 0.05) this.correct(p);
      return;
    }
    if (t < p.busyUntil) { if (Math.hypot(m.x - p.x, m.z - p.z) > 0.3) this.correct(p); return; }

    const maxSpeed = (role === 'seeker' ? GAME.SEEKER_SPEED : GAME.HIDER_SPEED) * GAME.SPRINT_MULT;
    const dt = Math.min(1, (t - p.lastMoveAt) / 1000);
    p.lastMoveAt = t;
    p.budget = Math.min(p.budget + maxSpeed * dt * 1.25, maxSpeed * 0.6 + 0.6);
    const dist = Math.hypot(m.x - p.x, m.z - p.z);
    if (dist > p.budget + 0.02) return this.correct(p);
    const solids = solidsFor(this.closedDoors);
    if (dist > 0 && !pathClear(p.x, p.z, m.x, m.z, R * 0.6, solids)) return this.correct(p);
    if (circleHits(m.x, m.z, R * 0.6, solids)) return this.correct(p);
    p.budget -= dist;
    p.x = m.x; p.z = m.z;
    if (isNum(m.r)) p.rot = m.r;
    if (ANIMS.has(m.a)) p.anim = m.a;
  }

  // -------------------------------------------------------------- actions
  cooldown(p, key, ms) {
    const t = now();
    if ((p.cool[key] || 0) > t) return false;
    p.cool[key] = t + ms;
    return true;
  }

  deny(p, why) { this.server.send(p.session.ws, { t: 'ev', k: 'denied', why }); }

  onAction(pid, m) {
    const p = this.get(pid);
    if (!p || typeof m.k !== 'string') return;
    const t = now();
    const role = this.roleOf(pid);
    const other = this.other(pid);
    const ws = p.session.ws;

    if (m.k === 'jump') {
      if (!this.inPlay() || this.frozen(t) || p.hiddenIn || !this.cooldown(p, 'jump', GAME.JUMP_COOLDOWN_MS)) return;
      if (role === 'seeker' && this.phase === 'hiding') return;
      if (other && other.sees) this.server.send(other.session.ws, { t: 'ev', k: 'jump', pid });
      return;
    }

    if (!this.inPlay()) return this.deny(p, 'not-playing');
    if (this.frozen(t)) return this.deny(p, 'paused');

    switch (m.k) {
      case 'door': {
        const d = DOOR_BY_ID[m.id];
        if (!d) return;
        if (p.hiddenIn) return this.deny(p, 'hidden');
        if (role === 'seeker' && this.phase === 'hiding') return this.deny(p, 'counting');
        if (Math.hypot(p.x - d.cx, p.z - d.cz) > GAME.REACH_DOOR + GAME.REACH_SLACK) return this.deny(p, 'far');
        if (!this.cooldown(p, 'door', GAME.DOOR_COOLDOWN_MS)) return;
        const closing = !this.closedDoors.has(d.id);
        if (closing && doorBlockedByPlayer(d, this.players.filter(q => !q.hiddenIn), R)) return this.deny(p, 'blocked');
        if (closing) this.closedDoors.add(d.id); else this.closedDoors.delete(d.id);
        for (const q of this.players) this.server.send(q.session.ws, { t: 'ev', k: 'door', id: d.id, open: !closing });
        this.broadcast();
        return;
      }
      case 'hide': {
        if (role !== 'hider') return this.deny(p, 'role');
        if (p.hiddenIn) return;
        const s = SPOT_BY_ID[m.id];
        if (!s) return;
        if (distToBox(p.x, p.z, s.box) > GAME.REACH_SPOT + GAME.REACH_SLACK) return this.deny(p, 'far');
        if (!this.cooldown(p, 'hide', GAME.HIDE_COOLDOWN_MS)) return this.deny(p, 'cooldown');
        p.hiddenIn = s.id;
        p.x = s.x; p.z = s.z; p.epoch++;
        p.anim = 'idle';
        this.makeNoise(p, 'rustle');
        this.broadcast();
        return;
      }
      case 'unhide': {
        if (role !== 'hider' || !p.hiddenIn) return;
        if (!this.cooldown(p, 'hide', GAME.HIDE_COOLDOWN_MS)) return this.deny(p, 'cooldown');
        const s = SPOT_BY_ID[p.hiddenIn];
        p.hiddenIn = null;
        p.x = s.ex; p.z = s.ez; p.epoch++;
        p.budget = 0.5; p.lastMoveAt = t;
        this.makeNoise(p, 'rustle');
        this.broadcast();
        return;
      }
      case 'search': {
        if (role !== 'seeker' || this.phase !== 'seeking') return this.deny(p, 'role');
        if (t < p.busyUntil) return;
        const s = SPOT_BY_ID[m.id];
        if (!s) return;
        if (distToBox(p.x, p.z, s.box) > GAME.REACH_SPOT + GAME.REACH_SLACK) return this.deny(p, 'far');
        p.busyUntil = t + GAME.SEARCH_LOCK_MS;
        if (other && other.hiddenIn === s.id) return this.endRound(p.pid, 'found', { spot: s.label });
        this.server.send(ws, { t: 'ev', k: 'empty', id: s.id });
        if (other && Math.hypot(other.x - p.x, other.z - p.z) < 8) {
          this.server.send(other.session.ws, { t: 'ev', k: 'searched', id: s.id });
        }
        return;
      }
      case 'catch': {
        if (role !== 'seeker' || this.phase !== 'seeking') return this.deny(p, 'role');
        if (t < p.busyUntil || !other) return;
        if (!this.cooldown(p, 'catch', 350)) return;
        if (!other.hiddenIn && Math.hypot(other.x - p.x, other.z - p.z) <= GAME.REACH_CATCH + GAME.REACH_SLACK &&
          canSee(p.x, p.z, other.x, other.z, occludersFor(this.closedDoors))) {
          return this.endRound(p.pid, 'caught');
        }
        this.server.send(ws, { t: 'ev', k: 'miss' });
        return;
      }
      default: return;
    }
  }

  makeNoise(hider, kind) {
    if (this.phase !== 'seeking') return;
    const seeker = this.get(this.seekerPid);
    if (!seeker || Math.hypot(seeker.x - hider.x, seeker.z - hider.z) > 11) return;
    const fuzz = () => (Math.random() - 0.5) * 3;
    this.server.send(seeker.session.ws, { t: 'ev', k: 'noise', kind, x: hider.x + fuzz(), z: hider.z + fuzz() });
  }

  onEmote(pid, e) {
    const p = this.get(pid);
    if (!p || !EMOTES.has(e) || !this.cooldown(p, 'emote', 1200)) return;
    for (const q of this.players) this.server.send(q.session.ws, { t: 'ev', k: 'emote', pid, e });
  }

  // -------------------------------------------------------------- tick
  tick(t) {
    if (this.pause) return;
    const playing = this.inPlay();

    if (playing && t >= this.resumeAt) {
      const hider = this.get(this.hiderPid), seeker = this.get(this.seekerPid);
      if (hider && seeker) {
        const occ = occludersFor(this.closedDoors);
        // visibility both ways (with a little hysteresis)
        const seekerSees = this.phase === 'seeking' && !hider.hiddenIn && canSee(seeker.x, seeker.z, hider.x, hider.z, occ);
        const hiderSees = !hider.hiddenIn && canSee(hider.x, hider.z, seeker.x, seeker.z, occ);
        if (seekerSees) seeker.seeUntil = t + GAME.VISIBLE_LINGER_MS;
        if (hiderSees) hider.seeUntil = t + GAME.VISIBLE_LINGER_MS;
        seeker.sees = this.phase === 'seeking' && !hider.hiddenIn && t < seeker.seeUntil;
        hider.sees = !hider.hiddenIn && t < hider.seeUntil;

        // bumping into the hider catches them
        if (this.phase === 'seeking' && seekerSees && Math.hypot(hider.x - seeker.x, hider.z - seeker.z) < GAME.AUTO_CATCH) {
          this.endRound(seeker.pid, 'caught');
          return;
        }
        // giggle hints for the seeker
        if (this.phase === 'seeking') {
          const left = this.endsAt - t;
          for (const g of GAME.GIGGLE_AT_MS) {
            if (left <= g && !this.giggles.has(g) && g < this.T.SEEK_MS) {
              this.giggles.add(g);
              const fuzz = () => (Math.random() - 0.5) * 5;
              this.server.send(seeker.session.ws, { t: 'ev', k: 'noise', kind: 'giggle', x: hider.x + fuzz(), z: hider.z + fuzz() });
              this.server.send(hider.session.ws, { t: 'ev', k: 'giggled' });
            }
          }
        }
      }
    }

    if (this.endsAt && t >= this.endsAt && ['countdown', 'hiding', 'seeking', 'roundEnd'].includes(this.phase)) {
      this.advance();
      return;
    }

    if (['countdown', 'hiding', 'seeking', 'roundEnd'].includes(this.phase)) this.sendSnapshots(t);
  }

  sendSnapshots(t) {
    const hider = this.get(this.hiderPid), seeker = this.get(this.seekerPid);
    for (const p of this.players) {
      if (!p.connected) continue;
      const o = this.other(p.pid);
      let visible = false;
      if (o) {
        if (this.phase === 'countdown' || this.phase === 'roundEnd') visible = true;
        else visible = p.sees;
      }
      const snap = { t: 's', n: t, o: visible && o ? { x: +o.x.toFixed(3), z: +o.z.toFixed(3), r: +o.rot.toFixed(3), a: o.anim } : null };
      if (p === hider && seeker && this.phase === 'seeking' && !visible) {
        const d = Math.hypot(hider.x - seeker.x, hider.z - seeker.z);
        snap.hb = d <= 4 ? 3 : d <= 8 ? 2 : d <= 13 ? 1 : 0;
      }
      this.server.send(p.session.ws, snap);
    }
  }

  // -------------------------------------------------------------- state
  publicState(forPid) {
    const me = this.get(forPid);
    return {
      t: 'room',
      v: ++this.version,
      code: this.code,
      phase: this.phase,
      now: now(),
      endsAt: this.endsAt || null,
      resumeAt: this.resumeAt > now() ? this.resumeAt : null,
      paused: this.pause ? { pid: this.pause.pid, remaining: this.pause.remaining, graceEndsAt: this.pause.since + this.T.GRACE_MS } : null,
      round: this.round,
      winScore: GAME.WIN_SCORE,
      durations: { hide: this.T.HIDE_MS, seek: this.T.SEEK_MS, countdown: this.T.COUNTDOWN_MS },
      hider: this.hiderPid,
      seeker: this.seekerPid,
      players: this.players.map(p => ({
        pid: p.pid, name: p.name, avatar: p.avatar, connected: p.connected, ready: p.ready, score: p.score,
        role: this.roleOf(p.pid),
        graceEndsAt: p.connected ? null : p.disconnectedAt + this.T.GRACE_MS,
      })),
      doors: [...this.closedDoors],
      result: this.result,
      history: this.history,
      champion: this.champion,
      rematch: [...this.rematch],
      notice: this.notice,
      you: me ? { pid: me.pid, x: me.x, z: me.z, rot: me.rot, e: me.epoch, hid: me.hiddenIn } : null,
    };
  }

  sendState(pid) {
    const p = this.get(pid);
    if (p) this.server.send(p.session.ws, this.publicState(pid));
  }

  broadcast() {
    if (this.closed) return;
    for (const p of this.players) this.sendState(p.pid);
  }
}
