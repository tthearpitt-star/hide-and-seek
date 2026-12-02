// Real-time sync server for The Art of Falling (WebSocket path /fws).
// Secret answers stay on the server until both players have answered.
import crypto from 'node:crypto';
import {
  newState, startGame, advance, sanitizeAnswer, bothAnswered, resolve, currentScene, scenePayload, revealPayload,
  dashboard, chapterView, rewardsView, endingView, snapshot, restoreSnapshot, letterFromPlayer, setIntensity,
} from './engine.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const INTENSITIES = ['sweet', 'flirty', 'midnight'];
const now = () => Date.now();
const other = s => (s === 1 ? 2 : 1);

export function cleanName(s) {
  if (typeof s !== 'string') return '';
  return s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
}

export class FallingServer {
  constructor({ log = () => {}, roomTtlMs = 3 * 24 * 3600 * 1000 } = {}) {
    this.log = log;
    this.sessions = new Map();
    this.rooms = new Map();
    this.roomTtlMs = roomTtlMs;
    this.sweepTimer = setInterval(() => this.sweep(), 60000);
  }

  stop() { clearInterval(this.sweepTimer); }
  stats() { return { rooms: this.rooms.size, sessions: this.sessions.size }; }

  onConnection(ws) {
    ws.isAlive = true;
    ws.session = null;
    ws.bucket = { tokens: 60, last: now() };
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const b = ws.bucket, t = now();
      b.tokens = Math.min(60, b.tokens + (t - b.last) * 0.04); b.last = t;
      if (b.tokens < 1) return;
      b.tokens--;
      let m;
      try { m = JSON.parse(data.toString()); } catch { return; }
      if (!m || typeof m.t !== 'string') return;
      try { this.handle(ws, m); } catch (e) { this.log('falling handler error', e); }
    });
    ws.on('close', () => this.onClose(ws));
    ws.on('error', () => {});
  }

  send(ws, o) { if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(o)); } catch {} } }
  err(ws, code, msg) { this.send(ws, { t: 'err', code, msg }); }

  onClose(ws) {
    const s = ws.session;
    if (!s || s.ws !== ws) return;
    s.ws = null; s.lastSeen = now();
    const room = s.roomId && this.rooms.get(s.roomId);
    if (room) { this.broadcast(room); this.notify(room, other(s.slot), { k: 'partnerAway' }); }
  }

  handle(ws, m) {
    if (m.t === 'ping') return this.send(ws, { t: 'pong', c: m.c, s: now() });
    if (m.t === 'hello') return this.hello(ws, m);
    const s = ws.session;
    if (!s) return this.err(ws, 'NO_SESSION', 'Please refresh.');
    s.lastSeen = now();
    const room = s.roomId ? this.rooms.get(s.roomId) : null;
    if (room) room.lastActive = now();
    switch (m.t) {
      case 'profile': {
        const name = cleanName(m.name); if (name) s.name = name;
        if (INTENSITIES.includes(m.intensity)) s.intensity = m.intensity;
        if (room && room.state.phase === 'lobby') {
          room.state.players[s.slot] = { name: s.name, intensity: s.intensity };
          setIntensity(room.state);
          this.broadcast(room);
        }
        return;
      }
      case 'create': return this.create(s);
      case 'join': return this.join(s, m.id);
      case 'resume': return this.resume(s, m);
      case 'leave': {
        if (room) { room.slots[s.slot] = null; this.notify(room, other(s.slot), { k: 'partnerLeft' }); this.broadcast(room); }
        s.roomId = null; s.slot = null;
        return this.send(ws, { t: 'left' });
      }
    }
    if (!room) return this.err(ws, 'NOT_IN_GAME', 'You are not in a game.');
    const st = room.state;
    switch (m.t) {
      case 'ready': {
        if (st.phase !== 'lobby') return;
        room.lobbyReady[s.slot] = !!m.v;
        if (room.lobbyReady[1] && room.lobbyReady[2] && room.slots[1] && room.slots[2] && st.players[1] && st.players[2]) {
          startGame(st);
          this.log(`falling ${room.id} started (${st.intensity})`);
        }
        return this.broadcast(room);
      }
      case 'answer': {
        if (st.phase !== 'scene' || st.answers[s.slot]) return;
        const scene = currentScene(st);
        if (!scene || m.sid !== scene.id) return; // answer for an old scene
        const a = sanitizeAnswer(scene, m.a, st, s.slot);
        if (!a) return this.err(ws, 'BAD_ANSWER', 'That answer could not be read — try again.');
        st.answers[s.slot] = a;
        if (bothAnswered(st)) resolve(st);
        else this.notify(room, other(s.slot), { k: 'partnerAnswered' });
        return this.broadcast(room);
      }
      case 'next': {
        if (!['intro', 'reveal', 'chapterEnd'].includes(st.phase)) return;
        if (m.phase && m.phase !== st.phase) return;
        st.ready[s.slot] = true;
        if (st.ready[1] && st.ready[2]) advance(st);
        else this.notify(room, other(s.slot), { k: 'partnerReady' });
        return this.broadcast(room);
      }
      case 'letter': {
        if (st.phase === 'lobby') return;
        const l = letterFromPlayer(st, s.slot, m.kind, m.text);
        if (!l) return;
        this.notify(room, other(s.slot), { k: 'letter', kind: l.kind });
        return this.broadcast(room);
      }
      case 'nudge': {
        if ((s.nudgeAt || 0) > now() - 8000) return;
        s.nudgeAt = now();
        this.notify(room, other(s.slot), { k: 'nudge' });
        return this.send(ws, { t: 'ev', k: 'nudged' });
      }
      default:
    }
  }

  hello(ws, m) {
    let s = typeof m.sid === 'string' ? this.sessions.get(m.sid) : null;
    if (s && s.ws && s.ws !== ws) { const old = s.ws; old.session = null; this.send(old, { t: 'kicked' }); try { old.close(4001, 'replaced'); } catch {} }
    if (!s) {
      s = { sid: crypto.randomBytes(18).toString('base64url'), ws: null, roomId: null, slot: null, name: '', intensity: 'flirty', lastSeen: now() };
      this.sessions.set(s.sid, s);
    }
    const name = cleanName(m.name); if (name) s.name = name;
    if (INTENSITIES.includes(m.intensity)) s.intensity = m.intensity;
    s.ws = ws; ws.session = s; s.lastSeen = now();
    const room = s.roomId && this.rooms.get(s.roomId);
    if (s.roomId && (!room || room.slots[s.slot] !== s.sid)) { s.roomId = null; s.slot = null; }
    this.send(ws, { t: 'welcome', sid: s.sid, room: s.roomId, slot: s.slot });
    if (s.roomId) { this.broadcast(room); this.notify(room, other(s.slot), { k: 'partnerBack' }); }
  }

  newId() {
    for (let i = 0; i < 1000; i++) {
      let c = '';
      for (let k = 0; k < 6; k++) c += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(c)) return c;
    }
    throw new Error('no ids');
  }

  makeRoom(id, state) {
    const room = { id, state: state || newState(id), slots: { 1: null, 2: null }, lobbyReady: { 1: false, 2: false }, lastActive: now(), v: 0 };
    this.rooms.set(id, room);
    return room;
  }

  bind(s, room, slot) {
    const prev = s.roomId && s.roomId !== room.id && this.rooms.get(s.roomId);
    if (prev && prev.slots[s.slot] === s.sid) { prev.slots[s.slot] = null; this.broadcast(prev); }
    room.slots[slot] = s.sid;
    s.roomId = room.id; s.slot = slot;
    if (room.state.phase === 'lobby') { room.state.players[slot] = { name: s.name || `Player ${slot}`, intensity: s.intensity }; setIntensity(room.state); }
  }

  create(s) {
    if (!s.name) return this.err(s.ws, 'NO_NAME', 'Choose a nickname first.');
    const room = this.makeRoom(this.newId());
    this.bind(s, room, 1);
    this.log(`falling ${room.id} created`);
    this.broadcast(room);
  }

  join(s, raw) {
    const id = typeof raw === 'string' ? raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    if (!/^[A-Z0-9]{6}$/.test(id)) return this.err(s.ws, 'BAD_ID', 'Game IDs have 6 letters/numbers.');
    if (!s.name) return this.err(s.ws, 'NO_NAME', 'Choose a nickname first.');
    const room = this.rooms.get(id);
    if (!room) return this.err(s.ws, 'NOT_FOUND', 'No game with that ID. If your game was saved, use “Continue a saved story”.');
    if (room.slots[1] === s.sid || room.slots[2] === s.sid) return this.broadcast(room);
    let slot = null;
    if (room.state.phase === 'lobby') slot = !room.slots[1] ? 1 : !room.slots[2] ? 2 : null;
    // returning on a new phone: take back your own seat by nickname if it's empty or offline
    if (!slot) for (const k of [1, 2]) {
      const p = room.state.players[k];
      const holder = room.slots[k] && this.sessions.get(room.slots[k]);
      if (p && p.name.toLowerCase() === s.name.toLowerCase() && (!holder || !holder.ws)) { slot = k; break; }
    }
    if (!slot) return this.err(s.ws, 'FULL', 'This game already has two players.');
    this.bind(s, room, slot);
    this.notify(room, other(slot), { k: 'partnerJoined', name: s.name });
    this.broadcast(room);
  }

  // Server restarted or the room expired: rebuild it from the latest save in either phone.
  resume(s, m) {
    const slot = m.slot === 2 ? 2 : m.slot === 1 ? 1 : null;
    const id = typeof m.id === 'string' ? m.id.toUpperCase() : '';
    let room = this.rooms.get(id);
    if (!room) {
      const st = restoreSnapshot(m.code);
      if (!st) return this.err(s.ws, 'BAD_SAVE', 'That save code is not valid.');
      if (this.rooms.has(st.id)) room = this.rooms.get(st.id);
      else { room = this.makeRoom(st.id, st); this.log(`falling ${st.id} restored from save`); }
    }
    let target = slot;
    if (!target) {
      const nm = (s.name || '').toLowerCase();
      target = [1, 2].find(k => room.state.players[k]?.name.toLowerCase() === nm) || null;
    }
    if (!target) return this.err(s.ws, 'WHO', 'Choose which player you are.');
    const holder = room.slots[target] && this.sessions.get(room.slots[target]);
    if (holder && holder !== s && holder.ws) return this.err(s.ws, 'FULL', 'That player is already connected on another phone.');
    this.bind(s, room, target);
    if (room.state.players[target]) s.name = room.state.players[target].name;
    this.notify(room, other(target), { k: 'partnerBack' });
    this.broadcast(room);
  }

  notify(room, slot, ev) {
    const sid = room.slots[slot];
    const s = sid && this.sessions.get(sid);
    if (s) this.send(s.ws, { t: 'ev', ...ev });
  }

  view(room, slot) {
    const st = room.state;
    const players = {};
    for (const k of [1, 2]) {
      const p = st.players[k];
      const sess = room.slots[k] && this.sessions.get(room.slots[k]);
      players[k] = p ? { name: p.name, intensity: p.intensity, connected: !!(sess && sess.ws), seated: !!room.slots[k] } : null;
    }
    const v = { t: 'state', v: ++room.v, id: room.id, slot, phase: st.phase, intensity: st.intensity, players };
    if (st.phase === 'lobby') { v.lobbyReady = room.lobbyReady; return v; }
    v.dash = dashboard(st, slot);
    v.rewards = rewardsView(st, slot);
    v.inbox = st.inbox.map(l => ({ id: l.id, mine: l.from === slot, kind: l.kind, text: l.text, at: l.at, free: !!l.free }));
    v.ready = { me: !!st.ready[slot], partner: !!st.ready[other(slot)] };
    if (['intro', 'scene', 'reveal', 'chapterEnd'].includes(st.phase)) v.chapter = chapterView(st, slot);
    if (st.phase === 'scene' || st.phase === 'reveal') v.scene = scenePayload(st, slot);
    if (st.phase === 'scene') { v.answered = !!st.answers[slot]; v.partnerAnswered = !!st.answers[other(slot)]; v.myAnswer = st.answers[slot]; }
    if (st.phase === 'reveal') v.reveal = revealPayload(st, slot);
    if (st.phase === 'ending') v.ending = endingView(st, slot);
    if (['intro', 'reveal', 'chapterEnd', 'ending'].includes(st.phase)) v.save = snapshot(st);
    return v;
  }

  broadcast(room) {
    for (const k of [1, 2]) {
      const s = room.slots[k] && this.sessions.get(room.slots[k]);
      if (s && s.ws) this.send(s.ws, this.view(room, k));
    }
  }

  sweep() {
    const t = now();
    for (const [id, room] of this.rooms) {
      const online = [1, 2].some(k => { const s = room.slots[k] && this.sessions.get(room.slots[k]); return s && s.ws; });
      if (!online && t - room.lastActive > this.roomTtlMs) this.rooms.delete(id);
    }
    for (const [sid, s] of this.sessions) if (!s.ws && t - s.lastSeen > this.roomTtlMs) this.sessions.delete(sid);
  }
}
