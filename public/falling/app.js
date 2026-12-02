// The Art of Falling — phone client. The server owns the story; this file only renders it.
const $ = id => document.getElementById(id);
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
const INT = {
  sweet: { e: '🌸', label: 'Sweet', blurb: 'Cute, playful, no dark turns.' },
  flirty: { e: '🌙', label: 'Flirty', blurb: 'Teasing, romantic, a little mysterious.' },
  midnight: { e: '🖤', label: 'Midnight', blurb: 'Darker scenes, deeper questions.' },
};
const ROLE = { 1: { e: '🌙', t: 'The Moon' }, 2: { e: '⭐', t: 'The Star' } };
const ENV = { red: '❤️ Red Envelope · romantic challenge', black: '🖤 Black Envelope · dark mystery', pink: '🩷 Pink Envelope · cute challenge', purple: '💜 Purple Envelope · secret confession', golden: '💛 Golden Envelope · special surprise' };
const METER_LABEL = { chemistry: '🔥', trust: '🤝', mystery: '🖤', playful: '😜', connection: '💞' };
const KEYS = 'ABCDE';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const md = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
const vibrate = p => { try { navigator.vibrate?.(p); } catch {} };

const app = {
  profile: LS.get('aof_profile', { name: '', intensity: 'flirty' }),
  sid: LS.get('aof_sid'),
  st: null,
  menuScreen: 'welcome',
  ui: { sel: {}, drafts: {}, opened: {} },
  viewKey: '',
  pending: null,
  read: new Set(LS.get('aof_read', [])),
  seenRewards: new Set(LS.get('aof_seen_rw', [])),
};

// ------------------------------------------------------------------ stars
(() => {
  const sky = $('sky');
  for (let i = 0; i < 90; i++) {
    const s = document.createElement('i');
    s.style.left = `${Math.random() * 100}%`; s.style.top = `${Math.random() * 100}%`;
    s.style.animationDelay = `${Math.random() * 4}s`;
    const z = Math.random() < 0.15 ? 3 : Math.random() < 0.4 ? 2 : 1;
    s.style.width = s.style.height = `${z}px`;
    sky.appendChild(s);
  }
})();

// ------------------------------------------------------------------ toasts
function toast(text, kind = '') {
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = text;
  $('toasts').appendChild(el);
  while ($('toasts').children.length > 2) $('toasts').firstChild.remove();
  setTimeout(() => el.remove(), 3300);
}

// ------------------------------------------------------------------ network
const net = {
  ws: null, retry: 0, timer: null, ping: null, last: 0, open: false, dead: false,
  connect() {
    clearTimeout(this.timer);
    if (this.ws) { try { this.ws.onclose = null; this.ws.close(); } catch {} }
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/fws`);
    this.ws = ws;
    showConn(true);
    ws.onopen = () => {
      this.retry = 0; this.last = performance.now();
      ws.send(JSON.stringify({ t: 'hello', sid: app.sid, name: app.profile.name, intensity: app.profile.intensity }));
      clearInterval(this.ping);
      this.ping = setInterval(() => { this.send({ t: 'ping', c: Date.now() }); if (performance.now() - this.last > 12000) { try { ws.close(); } catch {} } }, 4000);
    };
    ws.onmessage = e => { this.last = performance.now(); let m; try { m = JSON.parse(e.data); } catch { return; } onMessage(m); };
    ws.onclose = () => {
      clearInterval(this.ping);
      if (this.ws !== ws) return;
      this.open = false;
      if (this.dead) return;
      showConn(true);
      this.retry++;
      this.timer = setTimeout(() => this.connect(), Math.min(5000, 400 * 1.6 ** this.retry));
    };
    ws.onerror = () => {};
  },
  send(o) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; } return false; },
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { document.title = 'The Art of Falling'; if (!net.open && !net.dead) net.connect(); }
});
window.addEventListener('online', () => { if (!net.open && !net.dead) net.connect(); });

let connTimer = null;
function showConn(on) {
  clearTimeout(connTimer);
  if (!on) { $('conn').hidden = true; return; }
  const needed = app.st || app.pending || LS.get('aof_current');
  if (!needed) return;
  connTimer = setTimeout(() => { if (!net.open) { $('conn').hidden = false; $('conn-text').textContent = 'Reconnecting… your story is safe.'; } }, 1200);
}

function onMessage(m) {
  switch (m.t) {
    case 'welcome': {
      net.open = true; showConn(false);
      app.sid = m.sid; LS.set('aof_sid', m.sid);
      if (app.pending) { net.send(app.pending.msg); return; }
      if (!m.room) {
        const cur = LS.get('aof_current');
        const save = cur && LS.get(`aof_save_${cur}`);
        if (save) { app.pending = { msg: { t: 'resume', id: save.id, slot: save.slot, code: save.code } }; net.send(app.pending.msg); return; }
        if (cur) { LS.del('aof_current'); toast('That game was reset. Start a new story 💌', 'err'); }
        app.st = null; render();
      }
      return;
    }
    case 'state': return onState(m);
    case 'ev': return onEvent(m);
    case 'err':
      clearPending();
      toast(m.msg || 'Something went wrong', 'err');
      if (m.code === 'BAD_SAVE' || m.code === 'WHO') { LS.del('aof_current'); app.st = null; render(); }
      return;
    case 'left': app.st = null; LS.del('aof_current'); app.menuScreen = 'menu'; render(); return;
    case 'kicked': net.dead = true; $('conn').hidden = false; $('conn-text').textContent = 'This story is open on another tab or phone.'; return;
    default:
  }
}

function clearPending() {
  if (app.pending?.btn) app.pending.btn.classList.remove('loading');
  app.pending = null;
}
function sendPending(msg, btn) {
  clearPending();
  app.pending = { msg, btn };
  btn?.classList.add('loading');
  setTimeout(() => { if (app.pending?.msg === msg) { clearPending(); toast("Couldn't reach the game server. Try again.", 'err'); } }, 10000);
  if (!net.ws || net.ws.readyState > 1) net.connect();
  else if (net.open) net.send(msg);
}

function onState(m) {
  if (app.st && m.id === app.st.id && m.v <= app.st.v) return;
  const prev = app.st && app.st.id === m.id ? app.st : null;
  app.st = m;
  clearPending();
  LS.set('aof_current', m.id);
  if (m.save) {
    const me = m.players[m.slot], them = m.players[m.slot === 1 ? 2 : 1];
    LS.set(`aof_save_${m.id}`, { id: m.id, slot: m.slot, code: m.save, me: me?.name, partner: them?.name, ch: m.dash?.chapter || 1, phase: m.phase, at: Date.now() });
  }
  if (prev) {
    const t = partner(), pt = prev.players[prev.slot === 1 ? 2 : 1];
    if (t && !pt) { toast(`⭐ ${t.name} joined your story`, 'gold'); vibrate(80); }
    if (prev.phase === 'lobby' && m.phase === 'intro') vibrate([60, 40, 60]);
    if (m.phase === 'reveal' && prev.phase === 'scene') vibrate(70);
    const newRw = (m.rewards || []).filter(r => !(prev.rewards || []).some(p => p.id === r.id && p.body === r.body));
    for (const r of newRw) toast(`🎁 Unlocked: ${r.title}`, 'gold');
  }
  if (m.reveal?.music) music.setMood(m.reveal.music);
  render();
}

function onEvent(m) {
  const n = partner()?.name || 'Your partner';
  switch (m.k) {
    case 'partnerAnswered': if (!app.st?.answered) { toast(`🔒 ${n} has sealed their answer`); attention(); } break;
    case 'partnerReady': attention(); break;
    case 'letter': toast(`💌 A mysterious letter just arrived…`, 'gold'); vibrate([40, 30, 40]); attention(); break;
    case 'nudge': toast(`✨ ${n} is waiting for you`, 'gold'); vibrate([100, 60, 100]); attention(); break;
    case 'nudged': toast('Nudge sent ✨'); break;
    case 'partnerJoined': break;
    case 'partnerAway': toast(`🌘 ${n} stepped away. Your story waits.`); break;
    case 'partnerBack': toast(`🌕 ${n} is back`); break;
    case 'partnerLeft': toast(`${n} left the game`, 'err'); break;
    default:
  }
}
function attention() { if (document.hidden) document.title = '● Your turn — The Art of Falling'; }

const me = () => app.st?.players[app.st.slot];
const partner = () => app.st?.players[app.st.slot === 1 ? 2 : 1];

// ------------------------------------------------------------------ screens
function show(name) {
  for (const s of document.querySelectorAll('.screen')) s.classList.toggle('active', s.id === `s-${name}`);
  app.screen = name;
}

function render() {
  const st = app.st;
  document.body.classList.toggle('midnight', !!(st && (st.chapter?.midnight || st.scene?.midnight)));
  if (!st) { app.viewKey = ''; show(app.menuScreen); if (app.menuScreen === 'menu') renderMenu(); return; }
  if (st.phase === 'lobby') { show('lobby'); renderLobby(); return; }
  show('game');
  renderTop();
  const key = [st.id, st.phase, st.dash?.chapter, st.scene?.id, st.answered, st.ready?.me, st.ending?.key].join('|');
  if (key !== app.viewKey) { app.viewKey = key; renderStage(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  updateLive();
}

// ---------- welcome / profile / menu
$('btn-begin').addEventListener('click', () => {
  music.unlock();
  if (app.profile.name) { app.menuScreen = 'menu'; if (!net.ws || net.ws.readyState > 1) net.connect(); }
  else app.menuScreen = 'profile';
  render();
});

function renderIntensity() {
  $('intensity').innerHTML = Object.entries(INT).map(([k, v]) => `<button class="int" role="radio" aria-checked="${app.profile.intensity === k}" data-k="${k}"><span class="e">${v.e}</span><span><b>${v.label}</b><span>${v.blurb}</span></span></button>`).join('');
}
$('intensity').addEventListener('click', e => { const b = e.target.closest('.int'); if (b) { app.profile.intensity = b.dataset.k; renderIntensity(); } });
renderIntensity();
$('in-name').value = app.profile.name;
$('btn-profile').addEventListener('click', () => {
  const name = $('in-name').value.replace(/\s+/g, ' ').trim().slice(0, 14);
  if (!name) { toast('Choose a nickname first 🖤', 'err'); return; }
  app.profile.name = name;
  LS.set('aof_profile', app.profile);
  if (net.open) net.send({ t: 'profile', name, intensity: app.profile.intensity }); else net.connect();
  app.menuScreen = 'menu';
  render();
  const code = new URLSearchParams(location.search).get('game');
  if (code) joinId(code);
});
$('in-name').addEventListener('keydown', e => { if (e.key === 'Enter') $('btn-profile').click(); });
$('btn-edit').addEventListener('click', () => { app.menuScreen = 'profile'; render(); });

function renderMenu() {
  $('me-chip').innerHTML = `<span>${INT[app.profile.intensity].e}</span><span>Playing as <b>${esc(app.profile.name)}</b></span>`;
  const code = new URLSearchParams(location.search).get('game');
  if (code && !$('in-id').value) $('in-id').value = code.toUpperCase().slice(0, 6);
  const saves = Object.keys(localStorage).filter(k => k.startsWith('aof_save_')).map(k => LS.get(k)).filter(Boolean).sort((a, b) => b.at - a.at).slice(0, 4);
  $('saved-list').innerHTML = saves.length ? `<div class="saved"><p class="label">Your stories</p>${saves.map(s => `
    <div class="item"><span>${ROLE[s.slot].e} <b>${esc(s.me || '')}</b> &amp; ${esc(s.partner || '…')}<small>Game ${esc(s.id)} · ${s.phase === 'ending' ? 'Finished' : `Chapter ${s.ch}`}</small></span>
    <button class="btn small" data-resume="${esc(s.id)}">${s.phase === 'ending' ? 'View' : 'Continue'}</button></div>`).join('')}</div>` : '';
}
$('saved-list').addEventListener('click', e => {
  const b = e.target.closest('[data-resume]');
  if (!b) return;
  const s = LS.get(`aof_save_${b.dataset.resume}`);
  if (s) sendPending({ t: 'resume', id: s.id, slot: s.slot, code: s.code }, b);
});
$('btn-create').addEventListener('click', () => { music.unlock(); sendPending({ t: 'create' }, $('btn-create')); });
$('btn-join').addEventListener('click', () => { music.unlock(); joinId($('in-id').value); });
$('in-id').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6); });
function joinId(raw) {
  const id = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (id.length !== 6) { toast('Game IDs have 6 characters', 'err'); return; }
  sendPending({ t: 'join', id }, $('btn-join'));
}
$('btn-restore').addEventListener('click', () => {
  const raw = $('in-save').value.trim();
  const m = raw.match(/AOF1\.[A-Za-z0-9_-]+/);
  if (!m) { toast('Paste the whole save code (it starts with AOF1.)', 'err'); return; }
  let id = '';
  try {
    const b = m[0].slice(5).replace(/-/g, '+').replace(/_/g, '/');
    id = JSON.parse(decodeURIComponent(escape(atob(b + '='.repeat((4 - b.length % 4) % 4))))).id;
  } catch {}
  sendPending({ t: 'resume', id, slot: +$('in-slot').value, code: m[0] }, $('btn-restore'));
});

// ---------- lobby
function renderLobby() {
  const st = app.st;
  $('lobby-id').textContent = st.id;
  const pl = k => {
    const p = st.players[k];
    if (!p) return `<div class="pl empty"><div>${ROLE[k].e}<br>Waiting for<br>your partner…</div></div>`;
    const ready = st.lobbyReady?.[k];
    return `<div class="pl ${ready ? 'ready' : ''}"><span class="dot ${p.connected ? '' : 'off'}"></span><div class="r">${ROLE[k].e}</div>
      <div class="n">${esc(p.name)}</div><div class="t">Player ${k} · ${ROLE[k].t}</div>
      <div class="s">${k === st.slot ? 'You' : p.connected ? 'online' : 'away'} · ${INT[p.intensity].e} ${INT[p.intensity].label}<br>${ready ? '✓ Ready' : 'Not ready'}</div></div>`;
  };
  $('lobby-players').innerHTML = pl(1) + pl(2);
  const both = st.players[1] && st.players[2];
  $('lobby-howto').innerHTML = both
    ? `Story intensity: <b>${INT[st.intensity].e} ${INT[st.intensity].label}</b> (the gentler choice).<br>You are <b>${ROLE[st.slot].e} ${ROLE[st.slot].t}</b> — you'll see your own side of every scene. Some answers stay <b>secret</b> until you've both chosen.`
    : `<b>How to play together:</b><br>1. Tap <b>Send on WhatsApp</b> (or copy the Game ID).<br>2. Your partner opens the link, picks a nickname and joins.<br>3. Everything syncs automatically — no codes to copy back and forth.`;
  const ready = st.lobbyReady?.[st.slot];
  $('btn-ready').disabled = !both;
  $('btn-ready').textContent = ready ? '✓ Ready — waiting…' : "We're ready";
  $('lobby-status').textContent = !both ? '' : ready && !st.lobbyReady[st.slot === 1 ? 2 : 1] ? `Waiting for ${partner().name}…` : !ready && st.lobbyReady[st.slot === 1 ? 2 : 1] ? `${partner().name} is ready. Are you?` : '';
}
$('btn-ready').addEventListener('click', () => net.send({ t: 'ready', v: !app.st.lobbyReady?.[app.st.slot] }));
const inviteText = () => `🖤 Play “The Art of Falling” with me — a story for two phones.\nGame ID: ${app.st.id}\n${location.origin}/falling/?game=${app.st.id}`;
$('btn-wa').addEventListener('click', () => { window.open(`https://wa.me/?text=${encodeURIComponent(inviteText())}`, '_blank'); });
$('btn-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(inviteText()); toast('Invite copied 💌'); } catch { toast(`Game ID: ${app.st.id}`); } });
$('btn-leave-lobby').addEventListener('click', () => { net.send({ t: 'leave' }); });

// ---------- top bar
function renderTop() {
  const st = app.st, p = partner();
  $('tb-id').textContent = st.id;
  $('tb-partner').innerHTML = p ? `${ROLE[st.slot === 1 ? 2 : 1].e} ${esc(p.name)} <span class="${p.connected ? 'on' : 'off'}">●</span>` : '';
  const ch = st.dash?.chapter || 1;
  const frac = st.phase === 'chapterEnd' || st.phase === 'ending' ? 100 : Math.round(((st.dash?.scene || 1) - 1) / (st.dash?.scenes || 1) * 100);
  $('progress').innerHTML = Array.from({ length: 10 }, (_, i) => `<i class="${i + 1 < ch || st.phase === 'ending' ? 'done' : i + 1 === ch ? 'cur' : ''}" style="--p:${frac}%"></i>`).join('');
  const unread = (st.inbox || []).filter(l => !l.mine && !app.read.has(l.id)).length;
  $('inbox-badge').hidden = !unread; $('inbox-badge').textContent = unread;
  const newRw = (st.rewards || []).filter(r => !app.seenRewards.has(r.id)).length;
  $('tre-badge').hidden = !newRw; $('tre-badge').textContent = newRw;
}

// ------------------------------------------------------------------ stage
const stage = () => $('stage');
const pad = n => String(n).padStart(2, '0');

function renderStage() {
  const st = app.st;
  switch (st.phase) {
    case 'intro': return renderIntro();
    case 'scene': return st.answered ? renderSealed() : renderScene();
    case 'reveal': return renderReveal();
    case 'chapterEnd': return renderChapterEnd();
    case 'ending': return renderEnding();
    default: stage().innerHTML = '';
  }
}

function waitLine(label) {
  return `<p class="wait" id="live-wait">${label}</p>`;
}

function updateLive() {
  const st = app.st, n = esc(partner()?.name || 'your partner');
  const w = $('live-wait');
  if (w) {
    if (st.phase === 'scene' && st.answered) w.innerHTML = st.partnerAnswered ? `${n} has sealed theirs too — revealing…` : `<span class="dots">${n} is still choosing</span>`;
    else if (['intro', 'reveal', 'chapterEnd'].includes(st.phase)) w.innerHTML = st.ready?.me ? `<span class="dots">Waiting for ${n}</span>` : st.ready?.partner ? `✨ ${n} is ready — your turn` : '';
  }
  const nb = $('btn-nudge');
  if (nb) nb.hidden = !(st.phase === 'scene' ? st.answered && !st.partnerAnswered : st.ready?.me && !st.ready?.partner);
}

function nextButton(label) {
  return `<button class="btn primary" id="btn-next">${label}</button>${waitLine('')}<button class="btn ghost" id="btn-nudge" hidden>✨ Nudge ${esc(partner()?.name || '')}</button>`;
}
function wireNext() {
  const b = $('btn-next');
  if (b) b.onclick = () => { net.send({ t: 'next', phase: app.st.phase }); b.disabled = true; b.textContent = 'Waiting…'; };
  if (app.st.ready?.me && b) { b.disabled = true; b.textContent = 'Waiting…'; }
  const nb = $('btn-nudge');
  if (nb) nb.onclick = () => net.send({ t: 'nudge' });
  updateLive();
}

// ---------- intro
function renderIntro() {
  const c = app.st.chapter;
  stage().innerHTML = `
    <div class="card chapter-card">
      <div class="num">Chapter ${['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][c.n - 1]}</div>
      <h2>${esc(c.title)}</h2>
      <div class="tag">${esc(c.tagline)}</div>
      <p class="intro">${md(c.intro)}</p>
      ${c.midnight ? '<p class="fine">🕯️ Midnight Mode</p>' : ''}
    </div>
    ${c.mission ? `<div class="mission"><div class="h">🎭 Your secret mission · only you can see this</div><p>${md(c.mission)}</p><small>Complete it during this chapter — in the game or on WhatsApp. ${esc(partner()?.name || '')} will judge it at the end.</small></div>` : ''}
    <div class="sep">✦ ☾ ✦</div>
    ${dashMini()}
    ${nextButton(c.n === 1 ? 'Begin the story' : `Begin Chapter ${c.n}`)}`;
  wireNext();
}

function dashMini() {
  const d = app.st.dash;
  if (!d) return '';
  return `<div class="card"><div class="meters">${d.meters.map(meterHTML).join('')}</div><p class="disclaimer">Fictional game statistics — not a real measure of your relationship.</p></div>`;
}
function meterHTML(m) {
  return `<div class="meter"><div class="top"><span>${m.emoji} <b>${m.label}</b> ${m.delta > 0 ? `<span class="d">+${m.delta}</span>` : ''}</span><span>${m.value}</span></div><div class="bar"><i style="width:${m.value}%"></i></div></div>`;
}

// ---------- scenes
function sceneTop(sc) {
  const env = sc.envelope ? `<div class="feature">${ENV[sc.envelope]}</div>` : sc.feature ? `<span class="feature">${esc(sc.feature)}</span>` : '';
  const persp = sc.perspective ? (sc.perspective.includes('**“') ? `<div class="bubble">${md(sc.perspective)}</div>` : `<div class="persp">${md(sc.perspective)}</div>`) : '';
  return `<div class="scene-head"><span class="scene-no">Scene ${pad(sc.index + 1)} / ${pad(sc.count)}</span><span class="time">${esc(sc.time)}</span></div>
    <h2 class="scene-title">${esc(sc.title)}</h2>${env}
    ${sc.text ? `<p class="narr">${md(sc.text)}</p>` : ''}${persp}`;
}

function sel(sid) { return (app.ui.sel[sid] ||= {}); }

function renderScene() {
  const sc = app.st.scene;
  const s = sel(sc.id);
  let body = '';
  switch (sc.type) {
    case 'choice':
      body = `<div class="choices" id="opts">${sc.choices.map(c => choiceBtn(c.i, c.text, s.i === c.i)).join('')}
        ${sc.custom ? `<button class="choice ${s.i === -1 ? 'sel' : ''}" data-i="-1"><span class="k">${KEYS[sc.choices.length]}</span><span>✍️ Write your own response</span></button>` : ''}</div>
        <div id="custom-box" ${s.i === -1 ? '' : 'hidden'}><textarea id="custom" rows="3" maxlength="220" placeholder="Say it your way…">${esc(app.ui.drafts[sc.id] || '')}</textarea></div>
        <button class="btn primary" id="btn-seal" ${s.i == null ? 'disabled' : ''}>Seal my answer 🔒</button>`;
      break;
    case 'guess':
      body = `<p class="qlabel">${md(sc.q)}</p><div class="choices" data-group="mine">${sc.opts.map(o => choiceBtn(o.i, o.text, s.mine === o.i)).join('')}</div>
        <p class="qlabel">${md(sc.gq)}</p><div class="choices" data-group="guess">${sc.opts.map(o => choiceBtn(o.i, o.text, s.guess === o.i)).join('')}</div>
        <button class="btn primary" id="btn-seal" ${s.mine == null || s.guess == null ? 'disabled' : ''}>Seal both answers 🔒</button>`;
      break;
    case 'write':
      body = `<p class="prompt">${md(sc.prompt)}</p><textarea id="write" rows="5" maxlength="${sc.max}" placeholder="${esc(sc.placeholder)}">${esc(app.ui.drafts[sc.id] || '')}</textarea>
        <div class="count" id="wcount"></div><button class="btn primary" id="btn-seal">Seal it in an envelope 💌</button>
        <p class="fine">${esc(partner()?.name || 'They')} can't read it until they've written theirs.</p>`;
      break;
    case 'pick':
      body = `<div class="grid2">${sc.opts.map((o, i) => `<button class="tile ${s.i === i ? 'sel' : ''}" data-i="${i}"><span class="e">${o.emoji}</span><b>${esc(o.title)}</b>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</button>`).join('')}</div>
        <button class="btn primary" id="btn-seal" ${s.i == null ? 'disabled' : ''}>Choose in secret 🔒</button>`;
      break;
    case 'task':
      if (sc.locked) {
        body = `<div class="lock-ico">🔒</div><p class="narr" style="text-align:center">This envelope is still sealed. You'll find out why in a moment.</p><button class="btn primary" id="btn-locked">Continue</button>`;
      } else {
        const open = app.ui.opened[sc.id];
        body = `<div class="env ${open ? 'open' : ''}" data-c="${sc.envelope}" id="env"><div class="body"></div><div class="flap"></div><div class="seal">${sc.envelope === 'black' ? '☾' : '♥'}</div><div class="tap">Tap to break the seal</div></div>
          <div id="challenge" ${open ? '' : 'hidden'}><div class="letter-paper"><span class="from">${ENV[sc.envelope] || ''}</span>${md(sc.challenge)}</div>
          <p class="fine">Do it now (WhatsApp, a call, a voice note…), then tap Done. Passing is always okay — no penalties.</p>
          <div class="row" style="margin-top:12px"><button class="btn block" id="btn-pass">🙈 Pass</button><button class="btn primary" style="margin-top:0" id="btn-done">✅ Done</button></div></div>`;
      }
      break;
    case 'lock':
      body = `<div class="lock-ico">🔐</div><p class="prompt">${md(sc.prompt)}</p><input id="lockword" maxlength="30" placeholder="one word" autocomplete="off" autocapitalize="none" value="${esc(app.ui.drafts[sc.id] || '')}">
        <p class="fine">${esc(sc.hint)}</p><button class="btn primary" id="btn-seal">Try the lock 🗝️</button>`;
      break;
    case 'judge':
      body = `<div class="mission"><div class="h">🎭 ${esc(sc.partner)}'s secret mission was</div><p>“${md(sc.mission)}”</p></div>
        <p class="qlabel">Did they pull it off?</p>
        <div class="choices"><button class="choice" data-v="yes"><span class="k">✓</span><span>They did it ✅</span></button>
        <button class="choice" data-v="tried"><span class="k">~</span><span>They tried — adorably 🥹</span></button>
        <button class="choice" data-v="no"><span class="k">✕</span><span>Not this time ❌</span></button></div>`;
      break;
  }
  stage().innerHTML = `<div class="card">${sceneTop(sc)}${body}</div>`;
  wireScene(sc);
}

function choiceBtn(i, text, on) { return `<button class="choice ${on ? 'sel' : ''}" data-i="${i}"><span class="k">${KEYS[i]}</span><span>${md(text)}</span></button>`; }

function answer(a) { net.send({ t: 'answer', sid: app.st.scene.id, a }); const b = $('btn-seal'); if (b) { b.disabled = true; b.textContent = 'Sealing…'; } }

function wireScene(sc) {
  const s = sel(sc.id);
  const root = stage();
  const seal = $('btn-seal');
  if (sc.type === 'choice') {
    root.querySelector('#opts').onclick = e => {
      const b = e.target.closest('.choice'); if (!b) return;
      s.i = +b.dataset.i;
      root.querySelectorAll('#opts .choice').forEach(x => x.classList.toggle('sel', x === b));
      $('custom-box').hidden = s.i !== -1;
      if (s.i === -1) $('custom').focus();
      seal.disabled = false;
    };
    const ct = $('custom'); if (ct) ct.oninput = () => { app.ui.drafts[sc.id] = ct.value; };
    seal.onclick = () => {
      if (s.i === -1) { const t = $('custom').value.trim(); if (!t) { toast('Write something first ✍️'); return; } answer({ custom: t }); }
      else answer({ i: s.i });
    };
  }
  if (sc.type === 'guess') {
    root.querySelectorAll('[data-group]').forEach(g => g.onclick = e => {
      const b = e.target.closest('.choice'); if (!b) return;
      s[g.dataset.group] = +b.dataset.i;
      g.querySelectorAll('.choice').forEach(x => x.classList.toggle('sel', x === b));
      seal.disabled = s.mine == null || s.guess == null;
    });
    seal.onclick = () => answer({ mine: s.mine, guess: s.guess });
  }
  if (sc.type === 'write') {
    const ta = $('write'), cnt = $('wcount');
    const upd = () => { cnt.textContent = `${ta.value.length} / ${sc.max}`; app.ui.drafts[sc.id] = ta.value; };
    ta.oninput = upd; upd();
    seal.onclick = () => { const t = ta.value.trim(); if (!t) { toast('Your envelope is empty 💌'); return; } answer({ text: t }); };
  }
  if (sc.type === 'pick') {
    root.querySelector('.grid2').onclick = e => {
      const b = e.target.closest('.tile'); if (!b) return;
      s.i = +b.dataset.i;
      root.querySelectorAll('.tile').forEach(x => x.classList.toggle('sel', x === b));
      seal.disabled = false;
      const o = sc.opts[s.i]; if (o.mood) music.preview(o.mood);
    };
    seal.onclick = () => answer({ i: s.i });
  }
  if (sc.type === 'task') {
    if ($('btn-locked')) $('btn-locked').onclick = () => answer({ done: false });
    const env = $('env');
    if (env) env.onclick = () => { if (!env.classList.contains('open')) { env.classList.add('open'); app.ui.opened[sc.id] = true; setTimeout(() => { $('challenge').hidden = false; }, 450); vibrate(30); } };
    if ($('btn-done')) $('btn-done').onclick = () => answer({ done: true });
    if ($('btn-pass')) $('btn-pass').onclick = () => answer({ done: false });
  }
  if (sc.type === 'lock') {
    const inp = $('lockword');
    inp.oninput = () => { app.ui.drafts[sc.id] = inp.value; };
    inp.onkeydown = e => { if (e.key === 'Enter') seal.click(); };
    seal.onclick = () => { const t = inp.value.trim(); if (!t) { toast('Type one word 🗝️'); return; } answer({ text: t }); };
  }
  if (sc.type === 'judge') {
    root.querySelector('.choices').onclick = e => { const b = e.target.closest('.choice'); if (b) answer({ verdict: b.dataset.v }); };
  }
}

function myAnswerText() {
  const st = app.st, sc = st.scene, a = st.myAnswer;
  if (!a) return '';
  switch (sc.type) {
    case 'choice': return a.custom ? `“${a.custom}”` : sc.choices[a.i]?.text;
    case 'guess': return `You: ${sc.opts[a.mine].text} · Your guess: ${sc.opts[a.guess].text}`;
    case 'write': return 'Your letter is sealed in its envelope.';
    case 'pick': return `${sc.opts[a.i].emoji} ${sc.opts[a.i].title}`;
    case 'task': return sc.locked ? '' : a.done ? 'You did it ✅' : 'You passed 🙈';
    case 'lock': return `Your word: “${a.text}”`;
    case 'judge': return 'Verdict sealed.';
    default: return '';
  }
}

function renderSealed() {
  const sc = app.st.scene;
  stage().innerHTML = `<div class="card">${sceneTop({ ...sc, text: '', perspective: '' })}
    <div class="sealed"><div class="big">🔒</div><p>Your answer is sealed.</p><div class="mine">${md(myAnswerText())}</div>
    ${waitLine('')}<button class="btn ghost" id="btn-nudge" hidden>✨ Nudge ${esc(partner()?.name || '')}</button></div></div>`;
  $('btn-nudge').onclick = () => net.send({ t: 'nudge' });
  updateLive();
}

// ---------- reveal
function renderReveal() {
  const st = app.st, r = st.reveal, n = esc(partner()?.name || 'Them');
  let pair = '';
  const side = (who, cls, inner) => `<div class="side ${cls}"><div class="who">${who}</div>${inner}</div>`;
  switch (r.type) {
    case 'choice': case 'pick': case 'task': case 'lock':
      if (r.mine) pair = side('You', '', `<div class="what">${r.mine.emoji ? `${r.mine.emoji} ` : ''}${md(r.mine.text || r.mine.title || '')}</div>`) + side(n, 'them', `<div class="what">${r.theirs.emoji ? `${r.theirs.emoji} ` : ''}${md(r.theirs.text || r.theirs.title || '')}</div>`);
      break;
    case 'guess':
      pair = side('You', '', `<div class="what">${r.mine.emoji} ${md(r.mine.text)}</div><div class="gs">You guessed ${n} would say “${esc(r.guesses.mine.text)}” ${r.guesses.mine.hit ? '✅' : '❌'}</div>`)
        + side(n, 'them', `<div class="what">${r.theirs.emoji} ${md(r.theirs.text)}</div><div class="gs">They guessed you'd say “${esc(r.guesses.theirs.text)}” ${r.guesses.theirs.hit ? '✅' : '❌'}</div>`);
      break;
    case 'write': {
      const opened = app.ui.opened[`r-${st.scene.id}`];
      pair = `<div class="letter-paper" style="margin-bottom:12px"><span class="from">Your letter</span>${md(r.mine.text)}</div>
        <div class="env ${opened ? 'open' : ''}" data-c="red" id="renv"><div class="body"></div><div class="flap"></div><div class="seal">♥</div><div class="tap">Tap to open ${n}'s letter</div></div>
        <div id="rletter" ${opened ? '' : 'hidden'}><div class="letter-paper"><span class="from">From ${n}</span>${md(r.theirs.text)}</div></div>`;
      break;
    }
    case 'judge':
      pair = side('Your mission', '', `<div class="what serif">“${md(r.mine.text)}”</div><div class="gs">${n} says: ${esc(r.mine.verdict)}</div>`)
        + side(`${n}'s mission`, 'them', `<div class="what serif">“${md(r.theirs.text)}”</div><div class="gs">You said: ${esc(r.theirs.verdict)}</div>`);
      break;
  }
  const chips = [...(r.badges || []).map(b => `<span>${esc(b)}</span>`), ...Object.entries(r.deltas || {}).filter(([, v]) => v).map(([k, v]) => `<span class="up">${METER_LABEL[k]} +${v}</span>`)].join('');
  stage().innerHTML = `<div class="card"><div class="reveal-h">✦ Reveal ✦</div><h2 class="scene-title" style="text-align:center">${esc(r.title)}</h2>
    <div class="pair">${pair}</div>
    ${r.result ? `<p class="narr" style="text-align:center;margin-top:14px;font-size:1.3rem">${r.result.emoji} <b>${esc(r.result.title)}</b></p>` : ''}
    <div class="outcome">${r.lines.map(l => `<p>${md(l)}</p>`).join('')}</div>
    <div class="chips">${chips}</div>
    ${nextButton(st.dash.scene >= st.dash.scenes ? 'Finish the chapter' : 'Continue')}</div>`;
  const renv = $('renv');
  if (renv) renv.onclick = () => { renv.classList.add('open'); app.ui.opened[`r-${st.scene.id}`] = true; setTimeout(() => { $('rletter').hidden = false; }, 450); vibrate(30); };
  wireNext();
}

// ---------- chapter end
function renderChapterEnd() {
  const st = app.st, c = st.chapter;
  const fresh = (st.rewards || []).filter(r => r.ch === c.n);
  stage().innerHTML = `
    <div class="card chapter-card"><div class="num">Chapter ${c.n} complete</div><h2>${esc(c.title)}</h2>
      <div class="tag">${st.dash.clues ? `🗺️ Map pieces found: ${st.dash.clues}/3` : 'The night isn’t over yet.'}</div></div>
    <div class="card"><h3>Your game meters</h3><div class="meters">${st.dash.meters.map(meterHTML).join('')}</div>
      <p class="disclaimer">Fictional game statistics — not a real measure of your relationship.</p></div>
    ${fresh.map(rewardHTML).join('')}
    ${saveBox()}
    ${nextButton(c.n >= 10 ? 'See the ending' : `Continue to Chapter ${c.n + 1}`)}`;
  wireSave();
  wireNext();
  for (const r of fresh) app.seenRewards.add(r.id);
  LS.set('aof_seen_rw', [...app.seenRewards]);
}

function rewardHTML(r) {
  let body = md(r.body);
  if (r.id === 'bouquet') { const [flowers, ...rest] = r.body.split('\n'); body = `<div class="flowers">${esc(flowers)}</div>${md(rest.join('\n'))}`; }
  return `<div class="reward"><div class="h"><span>${r.emoji}</span><b>${esc(r.title)}</b></div><div class="body">${body}</div></div>`;
}

function saveBox() {
  if (!app.st.save) return '';
  return `<div class="savebox"><p class="label" style="margin-top:0">📜 Save code · Chapter ${app.st.dash.chapter}</p>
    <p class="fine" style="text-align:left;margin:0">Your story saves automatically on this phone. This code is a backup — send it to ${esc(partner()?.name || 'your partner')} so you can both continue on any phone.</p>
    <code>${esc(app.st.save)}</code><div class="row"><button class="btn small block" id="btn-save-wa">Send on WhatsApp</button><button class="btn small ghostline" id="btn-save-copy">Copy</button></div></div>`;
}
function saveMessage() {
  const st = app.st;
  return `🖤 The Art of Falling — save after Chapter ${st.dash.chapter}\nGame ID: ${st.id}\nPlayers: ${st.players[1].name} & ${st.players[2].name}\nContinue: ${location.origin}/falling/ → “Continue from a save code”\n\n${st.save}`;
}
function wireSave() {
  const wa = $('btn-save-wa'), cp = $('btn-save-copy');
  if (wa) wa.onclick = () => window.open(`https://wa.me/?text=${encodeURIComponent(saveMessage())}`, '_blank');
  if (cp) cp.onclick = async () => { try { await navigator.clipboard.writeText(saveMessage()); toast('Save code copied 📜'); } catch { toast('Copy failed — select the code manually', 'err'); } };
}

// ---------- ending
function renderEnding() {
  const st = app.st, e = st.ending;
  const rw = (st.rewards || []).slice().sort((a, b) => (a.id === 'letter' ? -1 : b.id === 'letter' ? 1 : 0));
  const s = e.stats;
  stage().innerHTML = `
    <div class="card ending"><p class="kicker">The ending you wrote together</p><div class="em">${e.emoji}</div><h2>${esc(e.title)}</h2><div class="sep">✦ ☾ ✦</div>
      <p class="text">${md(e.text)}</p></div>
    <div class="card"><h3>Your story in numbers</h3>
      <div class="profile-grid"><span>🎯 Guesses right</span><b>${s.guessHits[st.slot]} / ${s.guessRounds} (you) · ${s.guessHits[st.slot === 1 ? 2 : 1]} (${esc(partner()?.name)})</b>
      <span>🗺️ Map pieces</span><b>${s.clues} / 3</b><span>🎭 Missions won</span><b>${s.missions[st.slot]} (you) · ${s.missions[st.slot === 1 ? 2 : 1]}</b>
      <span>👑 Couple title</span><b>${esc(s.title || '—')}</b></div>
      <div class="meters">${st.dash.meters.map(m => meterHTML({ ...m, delta: 0 })).join('')}</div></div>
    ${rw.map(rewardHTML).join('')}
    <div class="card"><h3>All endings</h3><p class="fine" style="text-align:left;margin:0 0 8px">Play again with different choices to discover the others.</p>
      <div class="endings">${e.allEndings.map(x => `<span class="${x.got ? 'got' : ''}">${x.got ? `${x.emoji} ${esc(x.title)}` : '🔒 ???'}</span>`).join('')}</div></div>
    ${saveBox()}
    <button class="btn primary" id="btn-again">✦ Start a new story</button>`;
  wireSave();
  $('btn-again').onclick = () => { net.send({ t: 'leave' }); };
  for (const r of rw) app.seenRewards.add(r.id);
  LS.set('aof_seen_rw', [...app.seenRewards]);
  music.setMood('golden');
}

// ------------------------------------------------------------------ sheets
function openSheet(title, html, wire) {
  $('sheet-title').textContent = title;
  $('sheet-body').innerHTML = html;
  $('sheet').hidden = $('sheet-bg').hidden = false;
  wire?.();
}
function closeSheet() { $('sheet').hidden = $('sheet-bg').hidden = true; }
$('sheet-close').onclick = closeSheet; $('sheet-bg').onclick = closeSheet;

$('btn-dash').onclick = () => {
  const st = app.st, d = st.dash;
  openSheet('Game Dashboard', `
    <p class="kicker">Game profile</p>
    <div class="profile-grid"><span>🌙 Player 1</span><b>${esc(st.players[1]?.name)}</b><span>⭐ Player 2</span><b>${esc(st.players[2]?.name)}</b>
    <span>Game ID</span><b>${esc(st.id)}</b><span>Intensity</span><b>${INT[st.intensity].e} ${INT[st.intensity].label}</b>
    <span>Chapter</span><b>${d.chapter} / 10 · ${esc(d.chapterTitle)}</b><span>Scene</span><b>${d.scene} / ${d.scenes}</b>
    <span>Shared progress</span><b>${d.progress}%</b><span>Map pieces</span><b>${d.clues} / 3</b>
    ${d.title ? `<span>Couple title</span><b>${esc(d.title)}</b>` : ''}</div>
    <p class="kicker">Relationship game meters</p><div class="meters">${d.meters.map(meterHTML).join('')}</div>
    <p class="disclaimer">These are fictional game statistics, not actual measurements of relationship quality. “+” shows this chapter's change.</p>
    <button class="btn ghost" id="btn-leave-game">Leave this game (you can come back with the Game ID)</button>`, () => {
    $('btn-leave-game').onclick = () => { closeSheet(); net.send({ t: 'leave' }); };
  });
};

function inboxHTML(tab) {
  const st = app.st;
  const n = esc(partner()?.name || 'your partner');
  const tabs = `<div class="tabs"><button data-tab="in" class="${tab === 'in' ? 'on' : ''}">Received</button><button data-tab="out" class="${tab === 'out' ? 'on' : ''}">Sent</button><button data-tab="new" class="${tab === 'new' ? 'on' : ''}">✍️ Write a letter</button></div>`;
  if (tab === 'new') {
    return `${tabs}<div class="compose"><select id="lt-kind"><option>Anonymous compliment</option><option>Secret confession</option><option>A question</option><option>Mysterious invitation</option></select>
      <textarea id="lt-text" rows="5" maxlength="600" placeholder="Dear ${n}…"></textarea><button class="btn primary" id="lt-send">Send sealed letter 💌</button>
      <p class="fine">Letters arrive instantly with a mystery notification.</p></div>`;
  }
  const list = (st.inbox || []).filter(l => (tab === 'in' ? !l.mine : l.mine)).slice().reverse();
  if (!list.length) return `${tabs}<p class="empty">${tab === 'in' ? 'No letters yet. They arrive as you play — or whenever ' + n + ' writes one.' : 'You haven’t sent anything yet.'}</p>`;
  return tabs + list.map(l => `<div class="letter-item ${tab === 'in' && !app.read.has(l.id) ? 'unread' : ''}"><div class="k">${l.kind === 'Memory Vault' ? '🗝️' : '💌'} ${esc(l.kind)} · ${tab === 'in' ? `from ${n}` : `to ${n}`}</div><p>${md(l.text)}</p></div>`).join('');
}
function openInbox(tab = 'in') {
  openSheet('💌 Secret Inbox', inboxHTML(tab), () => {
    $('sheet-body').querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) openInbox(b.dataset.tab); };
    if (tab === 'in') { for (const l of app.st.inbox || []) if (!l.mine) app.read.add(l.id); LS.set('aof_read', [...app.read].slice(-400)); renderTop(); }
    const send = $('lt-send');
    if (send) send.onclick = () => {
      const text = $('lt-text').value.trim();
      if (!text) { toast('Write something first 💌'); return; }
      net.send({ t: 'letter', kind: $('lt-kind').value, text });
      toast('Letter sealed & sent 💌');
      openInbox('out');
    };
  });
}
$('btn-inbox').onclick = () => openInbox('in');

function openTreasures(tab = 'rewards') {
  const st = app.st;
  const tabs = `<div class="tabs"><button data-tab="rewards" class="${tab === 'rewards' ? 'on' : ''}">🎁 Rewards</button><button data-tab="vault" class="${tab === 'vault' ? 'on' : ''}">🗝️ Memory Vault</button><button data-tab="map" class="${tab === 'map' ? 'on' : ''}">🗺️ Map</button></div>`;
  let body = '';
  if (tab === 'rewards') body = (st.rewards || []).length ? st.rewards.map(rewardHTML).join('') : '<p class="empty">Rewards unlock as you play: a bouquet, a playlist, a couple title, a date invitation, a secret story and a love letter.</p>';
  if (tab === 'vault') {
    const v = (st.inbox || []).filter(l => l.kind === 'Memory Vault');
    body = v.length ? v.map(l => `<div class="letter-item"><div class="k">🗝️ ${l.mine ? 'Your memory' : `${esc(partner()?.name)}'s memory`}</div><p>${md(l.text)}</p></div>`).join('') : '<p class="empty">The Memory Vault opens in Chapter 3.</p>';
  }
  if (tab === 'map') body = `<p class="narr">Black envelopes hide pieces of an old map. Find all three… and something hidden may open at the end.</p><p style="font-size:2.4rem;text-align:center;letter-spacing:.3em">${[1, 2, 3].map(i => (i <= st.dash.clues ? '🗺️' : '▫️')).join('')}</p><p class="fine">${st.dash.clues} of 3 pieces found</p>`;
  openSheet('Treasures', tabs + body, () => {
    $('sheet-body').querySelector('.tabs').onclick = e => { const b = e.target.closest('[data-tab]'); if (b) openTreasures(b.dataset.tab); };
  });
  for (const r of st.rewards || []) app.seenRewards.add(r.id);
  LS.set('aof_seen_rw', [...app.seenRewards]);
  renderTop();
}
$('btn-treasure').onclick = () => openTreasures();

// ------------------------------------------------------------------ ambient music (synthesised)
const music = (() => {
  let ctx = null, gain = null, timer = null, step = 0, next = 0, mood = 'velvet', on = LS.get('aof_music', true);
  const MOODS = {
    velvet: { bpm: 60, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 55, 59]], type: 'sine' },
    ache: { bpm: 56, chords: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], type: 'triangle' },
    drive: { bpm: 84, chords: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], type: 'sawtooth', pulse: true },
    soft: { bpm: 70, chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], type: 'triangle', pluck: true },
    danger: { bpm: 66, chords: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]], type: 'sawtooth', drone: 40 },
    golden: { bpm: 72, chords: [[53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62], [57, 60, 64, 67]], type: 'triangle', pluck: true },
  };
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  function note(f, t, dur, vol, type) {
    const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    o.type = type; o.frequency.value = f; lp.type = 'lowpass'; lp.frequency.value = 1400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.8, dur * 0.3)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); lp.connect(g); g.connect(gain); o.start(t); o.stop(t + dur + 0.1);
  }
  function tick() {
    if (!ctx || ctx.state !== 'running') return;
    const m = MOODS[mood] || MOODS.velvet, beat = 60 / m.bpm;
    while (next < ctx.currentTime + 0.3) {
      const chord = m.chords[Math.floor(step / 8) % m.chords.length];
      if (step % 8 === 0) chord.forEach(n => note(hz(n), next, beat * 8, 0.05, m.type === 'sawtooth' ? 'triangle' : m.type));
      if (m.pluck && step % 2 === 0) note(hz(chord[(step / 2) % chord.length] + 12), next, beat * 1.2, 0.035, 'sine');
      if (m.pulse && step % 2 === 0) note(hz(chord[0] - 12), next, beat * 0.9, 0.06, 'triangle');
      if (m.drone && step % 16 === 0) note(hz(m.drone), next, beat * 16, 0.05, 'sine');
      if (step % 4 === 2 && Math.random() < 0.5) note(hz(chord[Math.floor(Math.random() * chord.length)] + 24), next, beat * 2, 0.015, 'sine');
      next += beat / 2; step++;
    }
  }
  function sync() { $('btn-music').classList.toggle('off', !on); if (gain) gain.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.4); }
  return {
    unlock() {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        ctx = new AC(); gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
        next = ctx.currentTime + 0.1; timer = setInterval(tick, 120);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      sync();
    },
    toggle() { on = !on; LS.set('aof_music', on); this.unlock(); sync(); toast(on ? '🎧 Music on' : '🔇 Music off'); },
    setMood(m) { if (MOODS[m]) mood = m; },
    preview(m) { this.setMood(m); },
  };
})();
$('btn-music').onclick = () => music.toggle();
document.addEventListener('pointerdown', () => music.unlock(), { once: true });

// ------------------------------------------------------------------ boot
(() => {
  const code = new URLSearchParams(location.search).get('game');
  if (code) $('in-id').value = code.toUpperCase().slice(0, 6);
  if (LS.get('aof_current') || app.sid) {
    // returning player: reconnect straight into the story
    if (app.profile.name) { app.menuScreen = 'menu'; net.connect(); }
  }
  render();
})();
window.__aof = { app, net };
