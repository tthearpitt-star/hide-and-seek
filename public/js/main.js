// App controller: screens, networking glue, local prediction, interpolation, HUD.
import { Net } from './net.js';
import { World } from './world.js';
import { Controls } from './controls.js';
import { sfx, unlockAudio, setSound, setMusic, setMood, audioState } from './audio.js';
import { GAME, AVATARS } from '/shared/constants.js';
import { SPOTS, SPOT_BY_ID, DOORS, DOOR_BY_ID, SPAWNS, solidsFor, moveCircle, distToBox, roomAt } from '/shared/map.js';

const $ = id => document.getElementById(id);
const AV = Object.fromEntries(AVATARS.map(a => [a.id, a]));
const EMOTES = ['❤️', '😂', '😱', '😘', '👀', '🙈'];
const R = GAME.PLAYER_RADIUS;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');

// ------------------------------------------------------------------ state
function loadProfile() {
  try {
    const p = JSON.parse(localStorage.getItem('hs_profile') || 'null');
    if (p && typeof p.name === 'string' && AV[p.avatar]) return p;
  } catch {}
  return { name: '', avatar: AVATARS[Math.floor(Math.random() * AVATARS.length)].id };
}

const app = {
  screen: null,
  menuScreen: 'welcome',
  profile: loadProfile(),
  pid: null,
  room: null,
  me: { x: SPAWNS.hider.x, z: SPAWNS.hider.z, rot: 0, epoch: -1, hidden: null, stamina: 1, anim: 'idle', lastSend: 0, lastSentX: 0, lastSentZ: 0, busyUntil: 0, pose: null },
  other: { buf: [], visible: false, lastO: 0, hb: null },
  pending: null,
  pendingTimer: null,
  wantRoom: sessionStorage.getItem('hs_inroom') === '1',
  urlCode: (new URLSearchParams(location.search).get('room') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6),
  closedDoors: new Set(),
  target: null,
  hideTarget: null,
  lastTimerSec: null,
  lastBeat: 0,
  connShownAt: 0,
  stats: { corr: [], denied: [] },
};

const world = new World($('scene'));
const net = new Net({ onMessage, onStatus });

const controls = new Controls({
  canvas: $('scene'), joyZone: $('joy-zone'), joyBase: $('joy-base'), joyKnob: $('joy-knob'),
  btnInteract: $('btn-interact'), btnHide: $('btn-hide'), btnSprint: $('btn-sprint'), btnJump: $('btn-jump'),
  onInteract: doInteract, onHide: doHide, onJump: doJump,
  onCamera: (dyaw, dpitch) => { world.cam.yaw += dyaw; world.cam.pitch = Math.max(0.18, Math.min(1.25, world.cam.pitch + dpitch)); },
  onZoom: d => { world.cam.dist = Math.max(3.5, Math.min(9, world.cam.dist + d)); },
});
$('joy-base').classList.add('idle');

// ------------------------------------------------------------------ helpers
const myRole = () => app.room?.players.find(p => p.pid === app.pid)?.role || null;
const mePlayer = () => app.room?.players.find(p => p.pid === app.pid) || null;
const partner = () => app.room?.players.find(p => p.pid !== app.pid) || null;
const fmt = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(text, kind = '', global = false) {
  const zone = global || app.screen !== 'game' ? $('gtoasts') : $('toasts');
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  zone.appendChild(el);
  while (zone.children.length > 3) zone.firstChild.remove();
  setTimeout(() => el.remove(), 2900);
}

function banner(text) {
  const b = $('banner');
  b.hidden = false;
  b.textContent = text;
  b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
  clearTimeout(banner.t);
  banner.t = setTimeout(() => { b.hidden = true; }, 1900);
}

function confetti(n = 90) {
  const box = $('confetti');
  const colors = ['#ff5c9a', '#ffd23f', '#3fa9ff', '#36cf7c', '#9b6bff', '#ff8a4c'];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.animationDuration = `${1.8 + Math.random() * 1.8}s`;
    c.style.animationDelay = `${Math.random() * 0.6}s`;
    c.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(c);
    setTimeout(() => c.remove(), 4400);
  }
}

function vibrate(p) { try { navigator.vibrate?.(p); } catch {} }

function btnLoading(btn, on) { btn.classList.toggle('loading', on); btn.disabled = on; }

// ------------------------------------------------------------------ screens
function showScreen(name) {
  if (app.screen === name) return;
  app.screen = name;
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === `s-${name}`);
  const inGame = name === 'game';
  $('hud').hidden = !inGame;
  document.body.classList.toggle('in-game', inGame);
  controls.setEnabled(inGame);
  $('touch').hidden = !(inGame && isTouch);
  if (!inGame) { $('ov-menu').hidden = true; $('emote-picker').hidden = true; world.setHighlight(null); setMood('menu'); }
}

function route() {
  const r = app.room;
  if (!r) return showScreen(app.menuScreen);
  if (r.phase === 'lobby') { showScreen('lobby'); renderLobby(); }
  else if (r.phase === 'matchEnd') { showScreen('champion'); renderChampion(); }
  else { showScreen('game'); renderHudStatic(); }
}

function goMenu(screen) { app.menuScreen = screen; if (!app.room) route(); }

// ---------- welcome / profile
$('btn-play').addEventListener('click', () => {
  unlockAudio(); sfx.click();
  if (app.profile.name) { startNet(); goMenu('menu'); renderMenu(); if (app.urlCode) joinCode(app.urlCode); }
  else goMenu('profile');
});

function renderAvatarGrid() {
  const grid = $('avatar-grid');
  grid.innerHTML = '';
  for (const a of AVATARS) {
    const b = document.createElement('button');
    b.className = 'av'; b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(app.profile.avatar === a.id));
    b.innerHTML = `<span class="emo">${a.emoji}</span><span class="nm">${a.name}</span>`;
    b.addEventListener('click', () => { unlockAudio(); sfx.pop(); app.profile.avatar = a.id; renderAvatarGrid(); });
    grid.appendChild(b);
  }
}
renderAvatarGrid();
$('in-name').value = app.profile.name;

function saveProfile() {
  const name = $('in-name').value.replace(/\s+/g, ' ').trim().slice(0, GAME.NAME_MAX);
  if (!name) { toast('Pick a name first 💕', 'err', true); $('in-name').focus(); return false; }
  app.profile.name = name;
  localStorage.setItem('hs_profile', JSON.stringify(app.profile));
  net.profile = app.profile;
  if (net.open) net.send({ t: 'profile', name: app.profile.name, avatar: app.profile.avatar });
  return true;
}
$('btn-profile-ok').addEventListener('click', () => {
  unlockAudio(); sfx.click();
  if (!saveProfile()) return;
  startNet();
  goMenu('menu'); renderMenu();
  if (app.urlCode) joinCode(app.urlCode);
});
$('in-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-profile-ok').click(); });

// ---------- menu
function renderMenu() {
  const a = AV[app.profile.avatar];
  $('me-chip').innerHTML = `<span class="emo">${a.emoji}</span><span></span>`;
  $('me-chip').lastChild.textContent = app.profile.name;
  if (app.urlCode && !$('in-code').value) $('in-code').value = app.urlCode;
}
$('btn-edit-profile').addEventListener('click', () => { sfx.click(); goMenu('profile'); });
$('btn-create').addEventListener('click', () => { unlockAudio(); sfx.click(); sendPending({ t: 'create' }, $('btn-create')); });
$('btn-join').addEventListener('click', () => { unlockAudio(); sfx.click(); joinCode($('in-code').value); });
$('in-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
$('in-code').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-join').click(); });

function joinCode(raw) {
  const code = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 6) { toast('Room codes have 6 characters', 'err'); return; }
  $('in-code').value = code;
  sendPending({ t: 'join', code }, $('btn-join'));
}

// Sends a room action as soon as we're connected; shows a spinner and never hangs forever.
function sendPending(msg, btn) {
  startNet();
  app.pending = { msg, btn };
  btnLoading(btn, true);
  clearTimeout(app.pendingTimer);
  app.pendingTimer = setTimeout(() => {
    if (app.pending) { btnLoading(app.pending.btn, false); app.pending = null; toast("Couldn't reach the server. Try again.", 'err'); }
  }, 9000);
  if (net.open) net.send(msg);
}
function clearPending() {
  if (app.pending) btnLoading(app.pending.btn, false);
  app.pending = null; clearTimeout(app.pendingTimer);
}

// ---------- lobby
function renderLobby() {
  const r = app.room;
  $('lobby-code').textContent = r.code;
  const notice = $('lobby-notice');
  notice.hidden = !r.notice; notice.textContent = r.notice ? `💔 ${r.notice}` : '';
  const me = mePlayer(), them = partner();
  const card = (p, you) => {
    if (!p) return `<div class="pcard empty"><span class="emo">❔</span>Waiting for partner…</div>`;
    const a = AV[p.avatar] || AVATARS[0];
    return `<div class="pcard"><span class="dot ${p.connected ? '' : 'off'}" title="${p.connected ? 'online' : 'offline'}"></span>
      <span class="emo">${a.emoji}</span><div class="nm">${esc(p.name)}</div><div class="you">${you ? 'YOU' : p.connected ? 'online' : 'reconnecting…'}</div>
      <span class="st ${p.ready ? 'ready' : ''}">${p.ready ? '✓ Ready' : 'Not ready'}</span></div>`;
  };
  $('lobby-players').innerHTML = `${card(me, true)}<div class="vs">💞</div>${card(them, false)}`;
  const rb = $('btn-ready');
  rb.disabled = !them || !them.connected;
  rb.classList.toggle('is-ready', !!me?.ready);
  rb.textContent = me?.ready ? '✓ Ready! (tap to cancel)' : "I'm Ready!";
  let status = 'Share the code with your partner 💌';
  if (them && !them.connected) status = `${them.name} is reconnecting…`;
  else if (them && me?.ready && !them.ready) status = `Waiting for ${them.name} to get ready…`;
  else if (them && !me?.ready && them.ready) status = `${them.name} is ready — are you?`;
  else if (them && !me?.ready) status = 'Both players must be ready to start';
  else if (them && me?.ready && them.ready) status = 'Starting…';
  $('lobby-status').textContent = status;
}
$('btn-ready').addEventListener('click', () => { unlockAudio(); const me = mePlayer(); net.send({ t: 'ready', v: !me?.ready }); sfx.ready(); });
$('btn-copy').addEventListener('click', async () => {
  sfx.click();
  const code = app.room?.code || '';
  try { await navigator.clipboard.writeText(code); toast('Code copied! 📋', 'good'); }
  catch { toast(`Code: ${code}`); }
});
$('btn-share').addEventListener('click', async () => {
  sfx.click();
  const code = app.room?.code || '';
  const url = `${location.origin}/?room=${code}`;
  const text = `Play Hide & Seek with me! 🙈 Room code: ${code}`;
  if (navigator.share) { try { await navigator.share({ title: 'Hide & Seek – Couple Edition', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Invite link copied! 💌', 'good'); }
  catch { toast(url); }
});
function leaveRoom() {
  sfx.click();
  net.send({ t: 'leave' });
  app.room = null; app.wantRoom = false; sessionStorage.removeItem('hs_inroom');
  clearCharacters();
  goMenu('menu'); renderMenu(); route();
}
$('btn-leave-lobby').addEventListener('click', leaveRoom);
$('btn-leave-champ').addEventListener('click', leaveRoom);
$('btn-leave-paused').addEventListener('click', leaveRoom);
$('btn-leave-game').addEventListener('click', leaveRoom);

// ---------- champion / rematch
function renderChampion() {
  const r = app.room;
  const champ = r.players.find(p => p.pid === r.champion);
  const iWon = r.champion === app.pid;
  $('champ-title').textContent = iWon ? 'You are the Champion!' : 'Champion!';
  $('champ-name').textContent = champ ? `${AV[champ.avatar]?.emoji || ''} ${champ.name}` : '';
  const me = mePlayer(), them = partner();
  const fs = p => p ? `<div class="fs ${p.pid === r.champion ? 'win' : ''}"><span class="emo">${AV[p.avatar]?.emoji}</span><span class="n">${p.score}</span><span class="tiny">${esc(p.name)}</span></div>` : '';
  $('final-score').innerHTML = `${fs(me)}<span class="dash">–</span>${fs(them)}`;
  const name = pid => esc(r.players.find(p => p.pid === pid)?.name || 'Player');
  $('history').innerHTML = r.history.map(h => {
    const verb = h.reason === 'found' ? `🔍 ${name(h.seeker)} found ${name(h.hider)}${h.spot ? ` (${esc(h.spot)})` : ''} in ${fmt(h.seekMs)}`
      : h.reason === 'caught' ? `🏃 ${name(h.seeker)} caught ${name(h.hider)} in ${fmt(h.seekMs)}`
        : `🙈 ${name(h.hider)} stayed hidden${h.spot ? ` (${esc(h.spot)})` : ''}`;
    return `<div><b>R${h.round}</b> · ${verb}</div>`;
  }).join('');
  const voted = new Set(r.rematch);
  const box = $('rematch-box');
  const btn = $('btn-rematch');
  if (!them || !them.connected) {
    box.textContent = them ? `${them.name} is reconnecting…` : 'Your partner left.';
    btn.disabled = true;
  } else {
    btn.disabled = false;
    box.innerHTML = r.players.map(p => `<span class="rv ${voted.has(p.pid) ? 'yes' : ''}">${AV[p.avatar]?.emoji} ${voted.has(p.pid) ? 'wants a rematch!' : 'thinking…'}</span>`).join('');
  }
  btn.textContent = voted.has(app.pid) ? '✖ Cancel rematch' : voted.size ? '💞 Accept rematch!' : '🔁 Rematch';
}
$('btn-rematch').addEventListener('click', () => { sfx.click(); net.send({ t: 'rematch', v: !app.room?.rematch.includes(app.pid) }); });

// ---------- HUD
function renderHudStatic() {
  const r = app.room;
  if (!r) return;
  const me = mePlayer(), them = partner();
  const pill = (p, el, prevScore) => {
    if (!p) { el.innerHTML = ''; return; }
    el.classList.toggle('off', !p.connected);
    el.innerHTML = `<span class="emo">${AV[p.avatar]?.emoji}</span><span class="nm"></span><span class="sc">${p.score}</span>`;
    el.querySelector('.nm').textContent = p.name;
    if (prevScore != null && prevScore !== p.score) el.querySelector('.sc').classList.add('bump');
  };
  pill(me, $('hud-me'), renderHudStatic.prev?.[me?.pid]);
  pill(them, $('hud-them'), renderHudStatic.prev?.[them?.pid]);
  renderHudStatic.prev = Object.fromEntries(r.players.map(p => [p.pid, p.score]));
  $('hud-round').textContent = `Round ${r.round} · to ${r.winScore}`;
  const role = myRole();
  const rb = $('hud-role');
  rb.className = `role-badge ${role || ''}`;
  rb.textContent = role === 'hider' ? '🙈 HIDER' : role === 'seeker' ? '🔍 SEEKER' : '';
  $('btn-hide').hidden = role !== 'hider';
}

// ------------------------------------------------------------------ networking
function startNet() { net.start(app.profile); }

function onStatus(status, info) {
  const conn = $('conn');
  const needed = app.wantRoom || app.room || app.pending;
  if (status === 'open') { conn.hidden = true; app.connShownAt = 0; $('btn-retry').hidden = true; return; }
  if (status === 'dead') {
    conn.hidden = false;
    $('conn-title').textContent = 'Opened somewhere else';
    $('conn-text').textContent = 'This game continues in another tab or window.';
    $('btn-retry').hidden = false; $('btn-retry').textContent = 'Play here instead';
    return;
  }
  if (!needed) return;
  if (!app.connShownAt) app.connShownAt = performance.now();
  // don't flash the overlay for very short blips
  setTimeout(() => {
    if (net.status === 'open') return;
    conn.hidden = false;
    $('conn-title').textContent = status === 'reconnecting' ? 'Reconnecting…' : 'Connecting…';
    $('conn-text').textContent = status === 'reconnecting' ? 'Your connection dropped. Hang tight — your spot is saved.' : 'Getting the house ready';
    $('btn-retry').hidden = !(info && info.attempt >= 4);
    $('btn-retry').textContent = 'Retry now';
  }, 350);
}
$('btn-retry').addEventListener('click', () => { net.stopped = false; net.retry = 0; net.connectNow(); });

function onMessage(m) {
  switch (m.t) {
    case 'welcome': {
      app.pid = m.pid;
      if ((m.name !== app.profile.name || m.avatar !== app.profile.avatar) && app.profile.name) {
        net.send({ t: 'profile', name: app.profile.name, avatar: app.profile.avatar });
      }
      if (!m.room && (app.room || app.wantRoom)) {
        // our room is gone (server restarted or we timed out)
        if (app.room) toast('That room has closed. Create a new one 💕', 'err', true);
        app.room = null; app.wantRoom = false; sessionStorage.removeItem('hs_inroom');
        clearCharacters();
        if (app.menuScreen === 'welcome') app.menuScreen = app.profile.name ? 'menu' : 'profile';
        renderMenu(); route();
      }
      if (app.pending) net.send(app.pending.msg);
      return;
    }
    case 'room': return onRoom(m);
    case 's': return onSnapshot(m);
    case 'corr':
      app.stats.corr.push({ from: [+app.me.x.toFixed(2), +app.me.z.toFixed(2)], to: [m.x, m.z], at: Date.now() });
      if (app.stats.corr.length > 20) app.stats.corr.shift();
      app.me.x = m.x; app.me.z = m.z; app.me.epoch = m.e;
      return;
    case 'ev': return onEvent(m);
    case 'err':
      clearPending();
      toast(m.msg || 'Something went wrong', 'err');
      return;
    case 'left':
      app.room = null; app.wantRoom = false; sessionStorage.removeItem('hs_inroom');
      clearCharacters();
      if (m.reason === 'timeout') toast('You were disconnected for too long.', 'err', true);
      goMenu('menu'); renderMenu(); route();
      return;
    case 'profile':
      return;
    case 'kicked':
      return;
    default:
  }
}

function clearCharacters() {
  for (const pid of [...world.characters.keys()]) world.removeCharacter(pid);
  world.setHighlight(null);
}

function ensureCharacters(r) {
  for (const p of r.players) {
    const c = world.characters.get(p.pid);
    if (!c || c.userAvatar !== p.avatar || c.userName !== p.name) {
      const nc = world.addCharacter(p.pid, p.avatar, p.name, p.pid !== app.pid);
      nc.userAvatar = p.avatar; nc.userName = p.name;
      if (p.pid !== app.pid) nc.setOpacity(0, true);
    }
  }
  for (const pid of [...world.characters.keys()]) if (!r.players.some(p => p.pid === pid)) world.removeCharacter(pid);
}

function onRoom(m) {
  if (app.room && app.room.code === m.code && m.v <= app.room.v) return; // stale
  const prev = app.room && app.room.code === m.code ? app.room : null;
  app.room = m;
  app.wantRoom = true;
  sessionStorage.setItem('hs_inroom', '1');
  clearPending();
  if (!prev) { app.urlCode = ''; history.replaceState(null, '', location.pathname); }

  ensureCharacters(m);
  // authoritative position (spawn / reconnect / hide / unhide)
  if (m.you && m.you.e !== app.me.epoch) {
    app.me.epoch = m.you.e; app.me.x = m.you.x; app.me.z = m.you.z; app.me.rot = m.you.rot;
    world.characters.get(app.pid)?.setFacing(m.you.rot, true);
  }
  const wasHidden = app.me.hidden;
  app.me.hidden = m.you?.hid || null;
  if (wasHidden !== app.me.hidden && m.phase !== 'roundEnd' && myRole() === 'hider') {
    if (app.me.hidden) { sfx.rustle(); world.wiggle(app.me.hidden); }
    else if (wasHidden) { sfx.rustle(); world.wiggle(wasHidden); }
  }
  const doorsChanged = !prev || prev.doors.join() !== m.doors.join();
  if (doorsChanged) world.setDoors(m.doors, !prev);
  app.closedDoors = new Set(m.doors);

  // people joining / leaving / connection changes
  if (prev) {
    const them = partner(), prevThem = prev.players.find(p => p.pid !== app.pid);
    if (them && !prevThem) { sfx.join(); toast(`${AV[them.avatar]?.emoji} ${them.name} joined!`, 'good'); vibrate(80); }
    if (!them && prevThem) sfx.leave();
    if (them && prevThem && them.connected !== prevThem.connected) {
      toast(them.connected ? `${them.name} is back! 💕` : `${them.name} lost connection…`, them.connected ? 'good' : 'err');
    }
  }
  if (!prev || prev.phase !== m.phase || prev.round !== m.round) onPhaseEnter(m, prev);
  if (prev && prev.resumeAt !== m.resumeAt && m.resumeAt) toast('Resuming…', 'good');
  route();
}

function onPhaseEnter(r, prev) {
  const role = myRole();
  const meC = world.characters.get(app.pid), themC = world.characters.get(partner()?.pid);
  for (const p of r.players) world.characters.get(p.pid)?.setRole(p.role);
  $('ov-result').hidden = true;
  switch (r.phase) {
    case 'countdown': {
      app.me.stamina = 1; app.me.busyUntil = 0; app.other.buf = []; app.other.visible = false; app.other.hb = null;
      const sp = role === 'hider' ? SPAWNS.hider : SPAWNS.seeker;
      world.cam.yaw = sp.rot + Math.PI; world.cam.pitch = 0.5; world.cam.h = null;
      world.cam.tx = app.me.x; world.cam.tz = app.me.z;
      if (meC) { meC.pose = 'normal'; meC.setOpacity(1, true); }
      if (themC) { themC.pose = 'normal'; }
      setMood('game'); sfx.whoosh();
      app.lastTimerSec = null;
      break;
    }
    case 'hiding':
      if (role === 'hider') { banner('HIDE! 🙈'); sfx.go(); }
      else { if (meC) meC.pose = 'counting'; sfx.beep(1); }
      if (themC && role === 'hider') themC.pose = 'counting';
      break;
    case 'seeking':
      if (meC) meC.pose = 'normal';
      if (themC) themC.pose = 'normal';
      if (role === 'seeker') { banner('GO FIND THEM! 🔍'); vibrate([120, 60, 120]); }
      else banner('Here they come! 😱');
      sfx.go();
      break;
    case 'roundEnd': showRoundResult(r); break;
    case 'matchEnd': {
      const won = r.champion === app.pid;
      if (won) { sfx.victory(); confetti(140); } else sfx.lose();
      setMood('menu');
      break;
    }
    case 'lobby':
      app.other.buf = []; app.other.visible = false;
      setMood('menu');
      break;
    default:
  }
}

function showRoundResult(r) {
  const res = r.result;
  if (!res) return;
  const won = res.winner === app.pid;
  const nameOf = pid => r.players.find(p => p.pid === pid)?.name || 'Player';
  const winner = r.players.find(p => p.pid === res.winner);
  $('res-round').textContent = `Round ${res.round}`;
  const title = res.reason === 'found' ? 'FOUND!' : res.reason === 'caught' ? 'CAUGHT!' : 'SURVIVED!';
  $('res-title').textContent = title;
  $('res-title').className = `res-title ${won ? 'win' : ''}`;
  $('res-avatar').textContent = AV[winner?.avatar]?.emoji || '🎉';
  const detail = res.reason === 'found' ? `${nameOf(res.seeker)} found ${nameOf(res.hider)}${res.spot ? ` in the ${res.spot}` : ''} after ${fmt(res.seekMs)}`
    : res.reason === 'caught' ? `${nameOf(res.seeker)} tagged ${nameOf(res.hider)} after ${fmt(res.seekMs)}`
      : `${nameOf(res.hider)} stayed hidden${res.spot ? ` in the ${res.spot}` : ''} all the way!`;
  $('res-detail').textContent = `${won ? 'You win the round! ' : ''}${detail}`;
  const plus = $('res-plus'); plus.style.animation = 'none'; void plus.offsetWidth; plus.style.animation = '';
  const me = mePlayer(), them = partner();
  $('res-score').textContent = `${AV[me?.avatar]?.emoji} ${me?.score ?? 0} – ${them?.score ?? 0} ${AV[them?.avatar]?.emoji}`;
  $('res-next').textContent = r.champion ? `🏆 ${nameOf(r.champion)} wins the championship!` : 'Next round: roles switch! 🔄';
  $('ov-result').hidden = false;
  if (won) { (res.reason === 'survived' ? sfx.survive : sfx.found)(); confetti(70); vibrate(150); }
  else { sfx.lose(); vibrate([60, 40, 60]); }
  const hiderC = world.characters.get(res.hider), seekerC = world.characters.get(res.seeker);
  if (hiderC) { hiderC.pose = res.reason === 'survived' ? 'celebrate' : 'caught'; hiderC.setOpacity(1); }
  if (seekerC) seekerC.pose = res.reason === 'survived' ? 'caught' : 'celebrate';
  world.cam.shake = 0.4;
  world.setHighlight(null);
}

function onSnapshot(m) {
  const o = app.other;
  const now = performance.now();
  if (m.o) {
    if (!o.visible || now - o.lastO > 450 || !o.buf.length) {
      o.buf = [];
      const c = world.characters.get(partner()?.pid);
      if (c) { c.group.position.set(m.o.x, 0, m.o.z); c.setFacing(m.o.r, true); }
    }
    o.buf.push({ n: m.n, x: m.o.x, z: m.o.z, r: m.o.r, a: m.o.a });
    if (o.buf.length > 40) o.buf.shift();
    o.visible = true; o.lastO = now;
  } else {
    o.visible = false;
  }
  o.hb = typeof m.hb === 'number' ? m.hb : null;
}

function onEvent(m) {
  const them = partner();
  switch (m.k) {
    case 'seekStart': break;
    case 'empty': {
      const s = SPOT_BY_ID[m.id];
      if (s) world.popText(s.x, (s.box.h || 1) + 0.9, s.z, 'Empty! 💨', '#7a6890');
      sfx.empty();
      break;
    }
    case 'searched': {
      const s = SPOT_BY_ID[m.id];
      if (s) { world.wiggle(s.id); toast(`😱 The seeker checked the ${s.label}!`, 'err'); }
      break;
    }
    case 'noise': {
      world.noiseMarker(m.x, m.z, m.kind);
      const { pan, vol } = spatial(m.x, m.z);
      (m.kind === 'giggle' ? sfx.giggle : sfx.rustle)(pan, vol);
      toast(m.kind === 'giggle' ? '🤭 You heard a giggle!' : '👂 You heard something rustle…');
      break;
    }
    case 'giggled': toast('🤭 You giggled! The seeker heard something…', 'err'); sfx.giggle(0, 0.6); break;
    case 'door': {
      const d = DOOR_BY_ID[m.id];
      if (d) { const { pan, vol } = spatial(d.cx, d.cz); sfx.door(m.open, pan, vol); }
      break;
    }
    case 'jump': world.characters.get(them?.pid)?.jump(); break;
    case 'emote': {
      const c = world.characters.get(m.pid);
      const mine = m.pid === app.pid;
      if (c && (mine ? !app.me.hidden : app.other.visible || app.room?.phase === 'lobby')) c.emote(m.e);
      if (!mine) { toast(`${them?.name || 'Partner'}: ${m.e}`); sfx.emote(); }
      break;
    }
    case 'miss': sfx.miss(); toast('Missed! Get closer 🏃'); break;
    case 'denied': {
      app.stats.denied.push(m.why);
      sfx.denied();
      const msg = { far: 'Get a little closer!', blocked: "Can't close — someone's in the doorway", counting: 'No peeking — you are counting! 🙈', paused: 'The game is paused', hidden: 'Unhide first' }[m.why];
      if (msg) toast(msg);
      break;
    }
    default:
  }
}

function spatial(x, z) {
  const dx = x - app.me.x, dz = z - app.me.z;
  const d = Math.hypot(dx, dz);
  const yaw = world.cam.yaw;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const pan = d > 0.1 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) : 0;
  return { pan: pan * 0.8, vol: Math.max(0.25, Math.min(1, 6 / (d + 1))) };
}

// ------------------------------------------------------------------ actions
function canAct() {
  const r = app.room;
  if (!r || !net.open || r.paused) return false;
  if (r.resumeAt && net.serverNow() < r.resumeAt) return false;
  return r.phase === 'hiding' || r.phase === 'seeking';
}

function doInteract() {
  if (!canAct()) return;
  const t = app.target;
  if (!t) { sfx.denied(); return; }
  const now = net.serverNow();
  if (t.k === 'catch') { net.send({ t: 'act', k: 'catch' }); sfx.whoosh(); world.characters.get(app.pid)?.jump(); }
  else if (t.k === 'search') {
    if (now < app.me.busyUntil) return;
    net.send({ t: 'act', k: 'search', id: t.id });
    app.me.busyUntil = now + GAME.SEARCH_LOCK_MS;
    world.wiggle(t.id); sfx.search();
    const c = world.characters.get(app.pid);
    if (c) { c.pose = 'search'; setTimeout(() => { if (c.pose === 'search') c.pose = 'normal'; }, GAME.SEARCH_LOCK_MS); }
  } else if (t.k === 'door') net.send({ t: 'act', k: 'door', id: t.id });
}

function doHide() {
  if (!canAct() || myRole() !== 'hider') return;
  if (app.me.hidden) { net.send({ t: 'act', k: 'unhide' }); return; }
  if (app.hideTarget) net.send({ t: 'act', k: 'hide', id: app.hideTarget.id });
  else { sfx.denied(); toast('Find a hiding spot first — look for the glowing ring ✨'); }
}

function doJump() {
  if (!canAct() || app.me.hidden) return;
  if (myRole() === 'seeker' && app.room.phase === 'hiding') return;
  const c = world.characters.get(app.pid);
  if (c && c.jumpT < 0) { c.jump(); sfx.jump(); net.send({ t: 'act', k: 'jump' }); }
}

// ---------- HUD buttons
function syncSoundButtons() {
  $('btn-sound').textContent = audioState.sound ? '🔊' : '🔇';
  $('btn-music').classList.toggle('off', !audioState.music);
}
syncSoundButtons();
$('btn-sound').addEventListener('click', () => { unlockAudio(); setSound(!audioState.sound); syncSoundButtons(); sfx.click(); });
$('btn-music').addEventListener('click', () => { unlockAudio(); setMusic(!audioState.music); syncSoundButtons(); sfx.click(); });
$('btn-menu').addEventListener('click', () => { sfx.click(); $('ov-menu').hidden = false; });
$('btn-resume').addEventListener('click', () => { sfx.click(); $('ov-menu').hidden = true; });
$('btn-emote').addEventListener('click', () => { sfx.click(); $('emote-picker').hidden = !$('emote-picker').hidden; });
for (const e of EMOTES) {
  const b = document.createElement('button');
  b.textContent = e; b.setAttribute('aria-label', `Send ${e}`);
  b.addEventListener('click', () => { net.send({ t: 'emote', e }); $('emote-picker').hidden = true; });
  $('emote-picker').appendChild(b);
}
document.addEventListener('pointerdown', () => unlockAudio(), { passive: true });

// ------------------------------------------------------------------ per-frame game logic
function updateGame(dt) {
  const r = app.room;
  const now = net.serverNow();
  const role = myRole();
  const me = app.me;
  const phase = r.phase;
  const meC = world.characters.get(app.pid);
  const them = partner();
  const themC = them ? world.characters.get(them.pid) : null;
  const frozen = !!r.paused || (r.resumeAt && now < r.resumeAt) || !net.open;
  const canMove = !frozen && !me.hidden && now >= me.busyUntil &&
    ((phase === 'hiding' && role === 'hider') || phase === 'seeking');

  // ---- local movement (client-side prediction; server validates)
  const input = controls.getMove();
  const mag = Math.min(1, Math.hypot(input.x, input.y));
  let anim = 'idle';
  if (canMove && mag > 0.05) {
    const base = role === 'seeker' ? GAME.SEEKER_SPEED : GAME.HIDER_SPEED;
    const sprinting = controls.sprint && me.stamina > 0.02;
    const speed = base * (sprinting ? GAME.SPRINT_MULT : 1) * (0.35 + 0.65 * mag);
    if (sprinting) me.stamina = Math.max(0, me.stamina - GAME.STAMINA_DRAIN * dt);
    else me.stamina = Math.min(1, me.stamina + GAME.STAMINA_REGEN * dt);
    const yaw = world.cam.yaw;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
    const ix = input.x / (Math.hypot(input.x, input.y) || 1), iy = input.y / (Math.hypot(input.x, input.y) || 1);
    const vx = (rx * ix + fx * iy) * speed * dt, vz = (rz * ix + fz * iy) * speed * dt;
    const p = moveCircle(me.x, me.z, vx, vz, R, solidsFor(app.closedDoors));
    me.x = p.x; me.z = p.z;
    me.rot = Math.atan2(vx, vz);
    anim = sprinting ? 'run' : 'walk';
  } else {
    me.stamina = Math.min(1, me.stamina + GAME.STAMINA_REGEN * dt);
  }
  me.anim = anim;

  // ---- send position at ~20 Hz
  const t = performance.now();
  if (canMove && t - me.lastSend >= 50) {
    const moved = Math.abs(me.x - me.lastSentX) > 0.002 || Math.abs(me.z - me.lastSentZ) > 0.002;
    if (moved || t - me.lastSend > 400 || anim !== me.lastAnim) {
      net.send({ t: 'move', x: +me.x.toFixed(3), z: +me.z.toFixed(3), r: +me.rot.toFixed(3), a: anim, e: me.epoch });
      me.lastSend = t; me.lastSentX = me.x; me.lastSentZ = me.z; me.lastAnim = anim;
    }
  }

  // ---- my character
  if (meC) {
    meC.group.position.set(me.x, 0, me.z);
    meC.setFacing(me.rot);
    meC.moving = anim === 'run' ? 2 : anim === 'walk' ? 1 : 0;
    meC.setOpacity(me.hidden && phase !== 'roundEnd' ? 0 : 1);
    if (phase === 'hiding' && role === 'seeker') meC.pose = 'counting';
  }

  // ---- partner (interpolated ~110 ms in the past)
  if (themC) {
    const o = app.other;
    const showAll = phase === 'countdown' || phase === 'roundEnd';
    const visible = o.visible && (showAll || t - o.lastO < 400);
    if (visible && o.buf.length) {
      const rt = now - 110;
      let a = o.buf[0], b = o.buf[o.buf.length - 1];
      for (let i = o.buf.length - 1; i >= 0; i--) if (o.buf[i].n <= rt) { a = o.buf[i]; b = o.buf[i + 1] || a; break; }
      const span = b.n - a.n;
      const k = span > 0 ? Math.max(0, Math.min(1, (rt - a.n) / span)) : 1;
      const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
      themC.group.position.set(x, 0, z);
      themC.setFacing(b.r);
      themC.moving = b.a === 'run' ? 2 : b.a === 'walk' ? 1 : 0;
      themC.setOpacity(1);
    } else {
      themC.moving = 0;
      themC.setOpacity(0);
    }
  }

  // ---- interaction targets
  computeTargets(role, phase, now);

  // ---- camera
  let cx = me.x, cz = me.z;
  if (phase === 'roundEnd' && r.result) {
    const hiderC = world.characters.get(r.result.hider);
    if (hiderC) { cx = hiderC.group.position.x; cz = hiderC.group.position.z; }
  }
  world.followCamera(dt, cx, cz, { dist: me.hidden ? 5 : undefined });

  // ---- HUD
  updateHud(now, role, phase, frozen);
}

function computeTargets(role, phase, now) {
  const me = app.me;
  let target = null, hideTarget = null;
  const playing = (phase === 'hiding' || phase === 'seeking') && !(role === 'seeker' && phase === 'hiding');
  if (playing && !me.hidden) {
    // nearest spot
    let best = null, bd = Infinity;
    for (const s of SPOTS) {
      const d = distToBox(me.x, me.z, s.box);
      if (d <= GAME.REACH_SPOT && d < bd) { bd = d; best = s; }
    }
    if (role === 'hider' && best) hideTarget = best;
    if (role === 'seeker' && phase === 'seeking') {
      const themC = world.characters.get(partner()?.pid);
      if (app.other.visible && themC && Math.hypot(themC.group.position.x - me.x, themC.group.position.z - me.z) <= GAME.REACH_CATCH) {
        target = { k: 'catch', x: themC.group.position.x, z: themC.group.position.z, r: 0.8, h: 1.6, color: '#ff7a3f' };
      } else if (best && now >= me.busyUntil) {
        target = { k: 'search', id: best.id, label: best.label, x: best.x, z: best.z, r: Math.max(best.box.w, best.box.d) * 0.62 + 0.3, h: best.box.h };
      }
    }
    if (!target) {
      let bdoor = null, dd = Infinity;
      for (const d of DOORS) {
        const dist = Math.hypot(me.x - d.cx, me.z - d.cz);
        if (dist <= GAME.REACH_DOOR && dist < dd) { dd = dist; bdoor = d; }
      }
      if (bdoor) target = { k: 'door', id: bdoor.id, open: !app.closedDoors.has(bdoor.id), x: bdoor.cx, z: bdoor.cz, r: 0.9, h: 2.3, color: '#9fe3ff' };
    }
  }
  app.target = target;
  app.hideTarget = hideTarget;
  const hl = target || (hideTarget ? { x: hideTarget.x, z: hideTarget.z, r: Math.max(hideTarget.box.w, hideTarget.box.d) * 0.62 + 0.3, h: hideTarget.box.h, color: '#7ff0b0' } : null);
  world.setHighlight(hl);

  // buttons + prompt
  const bi = $('btn-interact');
  const ico = bi.querySelector('.ico'), lbl = bi.querySelector('.lbl');
  bi.classList.toggle('catch', target?.k === 'catch');
  if (!target) { bi.disabled = true; ico.textContent = '✋'; lbl.textContent = 'Interact'; }
  else {
    bi.disabled = false;
    if (target.k === 'catch') { ico.textContent = '🫵'; lbl.textContent = 'CATCH!'; }
    else if (target.k === 'search') { ico.textContent = '🔍'; lbl.textContent = `Search ${target.label}`; }
    else { ico.textContent = '🚪'; lbl.textContent = target.open ? 'Close door' : 'Open door'; }
  }
  const bh = $('btn-hide');
  if (role === 'hider') {
    bh.disabled = !me.hidden && !hideTarget;
    bh.querySelector('.ico').textContent = me.hidden ? '👀' : '🙈';
    bh.querySelector('.lbl').textContent = me.hidden ? 'Come out' : hideTarget ? `Hide: ${hideTarget.label}` : 'Hide';
  }
  // desktop prompt
  const pr = $('prompt');
  let text = '';
  if (!isTouch) {
    if (role === 'hider' && me.hidden) text = '<kbd>Q</kbd>Come out';
    else if (target?.k === 'catch') text = '<kbd>E</kbd>CATCH!';
    else if (target?.k === 'search') text = `<kbd>E</kbd>Search ${esc(target.label)}`;
    else if (hideTarget) text = `<kbd>Q</kbd>Hide: ${esc(hideTarget.label)}${target?.k === 'door' ? ` &nbsp; <kbd>E</kbd>${target.open ? 'Close' : 'Open'} door` : ''}`;
    else if (target?.k === 'door') text = `<kbd>E</kbd>${target.open ? 'Close' : 'Open'} door`;
  }
  pr.hidden = !text;
  if (text && pr.innerHTML !== text) pr.innerHTML = text;
}

function updateHud(now, role, phase, frozen) {
  const r = app.room;
  // timer
  let remaining = 0;
  if (r.paused) remaining = r.paused.remaining;
  else if (r.endsAt) remaining = Math.max(0, r.endsAt - Math.max(now, r.resumeAt || 0));
  const timer = $('hud-timer');
  const shown = phase === 'roundEnd' ? '—' : fmt(remaining);
  if (timer.textContent !== shown) timer.textContent = shown;
  const urgent = phase === 'seeking' && remaining < 10000 && !r.paused;
  timer.classList.toggle('urgent', urgent);
  const sec = Math.ceil(remaining / 1000);
  if (sec !== app.lastTimerSec) {
    if (urgent && sec > 0 && sec !== app.lastTimerSec) sfx.tick();
    app.lastTimerSec = sec;
  }
  setMood(phase === 'seeking' && remaining < 20000 ? 'tense' : 'game');
  const phaseText = { countdown: 'Get ready', hiding: role === 'hider' ? 'Hide now!' : 'Seeker counting', seeking: role === 'seeker' ? 'Find them!' : 'Stay hidden!', roundEnd: 'Round over' }[phase] || '';
  if ($('hud-phase').textContent !== phaseText) $('hud-phase').textContent = phaseText;
  const room = roomAt(app.me.x, app.me.z);
  const where = app.me.hidden ? `🤫 ${SPOT_BY_ID[app.me.hidden]?.label}` : room ? `📍 ${room.name}` : '';
  if ($('hud-where').textContent !== where) $('hud-where').textContent = where;

  // stamina
  const st = `scaleX(${app.me.stamina.toFixed(3)})`;
  $('stam-fill').style.transform = st; $('stam-fill-desk').style.transform = st;

  // countdown overlay (also used for the short "resuming" freeze)
  const cd = $('ov-countdown');
  const resuming = r.resumeAt && now < r.resumeAt && !r.paused;
  if ((phase === 'countdown' || resuming) && !r.paused) {
    cd.hidden = false;
    const n = Math.max(1, Math.ceil(((resuming ? r.resumeAt : r.endsAt) - now) / 1000));
    $('cd-round').textContent = resuming ? 'Resuming' : `Round ${r.round}`;
    const roleEl = $('cd-role');
    const roleText = resuming ? '' : role === 'hider' ? 'You are the HIDER 🙈' : 'You are the SEEKER 🔍';
    if (roleEl.textContent !== roleText) { roleEl.textContent = roleText; roleEl.className = `cd-role ${role}`; }
    $('cd-tip').textContent = resuming ? '' : role === 'hider' ? 'You get 20 seconds to hide. Wardrobes, under the bed, behind walls…' : `Close your eyes for 20 seconds, then find ${partner()?.name || 'them'}!`;
    const num = $('cd-num');
    if (num.textContent !== String(n)) { num.textContent = String(n); num.classList.remove('tick'); void num.offsetWidth; num.classList.add('tick'); sfx.beep(n); }
  } else cd.hidden = true;

  // seeker blindfold
  const blind = $('ov-blind');
  if (phase === 'hiding' && role === 'seeker' && !r.paused) {
    blind.hidden = false;
    const n = String(Math.max(0, Math.ceil(remaining / 1000)));
    if ($('blind-num').textContent !== n) { $('blind-num').textContent = n; if (+n <= 3 && +n > 0) sfx.beep(1); }
    $('blind-name').textContent = partner()?.name || 'Your partner';
  } else blind.hidden = true;

  // hidden vignette
  const hid = $('ov-hidden');
  hid.hidden = !(app.me.hidden && phase !== 'roundEnd');
  if (!hid.hidden) $('hid-label').textContent = `🤫 Hiding in: ${SPOT_BY_ID[app.me.hidden]?.label}`;

  // heartbeat meter for the hider
  const heart = $('heart');
  const hb = app.other.hb;
  if (role === 'hider' && phase === 'seeking' && hb != null && !r.paused) {
    heart.hidden = false;
    heart.className = `heart-meter l${hb}`;
    $('heart-label').textContent = ['Safe… for now', 'Seeker nearby', 'Getting close!', 'VERY CLOSE!'][hb];
    const interval = [1700, 1100, 650, 380][hb];
    const t = performance.now();
    if (t - app.lastBeat > interval) { app.lastBeat = t; sfx.heartbeat(hb); if (hb === 3) vibrate(30); }
  } else heart.hidden = true;

  // pause overlay
  const pz = $('ov-paused');
  if (r.paused && r.paused.pid !== app.pid) {
    pz.hidden = false;
    const p = r.players.find(q => q.pid === r.paused.pid);
    $('paused-title').textContent = `${p?.name || 'Your partner'} disconnected`;
    $('paused-text').textContent = `Waiting for them to come back… ${fmt(r.paused.graceEndsAt - now)}`;
  } else pz.hidden = true;

  $('btn-jump').disabled = !!(frozen || app.me.hidden);
}

// ------------------------------------------------------------------ main loop
let last = performance.now();
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  try {
    if (app.screen === 'game' && app.room) updateGame(dt);
    else world.orbitCamera(dt);
    world.update(dt);
    world.render();
  } catch (e) {
    console.error(e);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------------------------ boot
if (app.wantRoom && net.sid) {
  // page was refreshed while in a room: reconnect straight away
  app.menuScreen = app.profile.name ? 'menu' : 'profile';
  startNet();
  renderMenu();
  route();
} else {
  route();
  if (app.urlCode) $('in-code').value = app.urlCode;
}

window.__hs = { app, net, world }; // handy for debugging
