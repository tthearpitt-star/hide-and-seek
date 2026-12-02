// Game engine for The Art of Falling: pure state functions (no networking).
import {
  CHAPTERS, TONES, ROLES, INTENSITY, ENVELOPES, SOUNDTRACKS, SOUNDTRACK_BY_ID, DATE_PLACES, MISSIONS, PAIR_LINES, ENDINGS,
} from './story.js';

export const METERS = [
  { id: 'chemistry', label: 'Chemistry', emoji: '🔥' },
  { id: 'trust', label: 'Trust', emoji: '🤝' },
  { id: 'mystery', label: 'Mystery', emoji: '🖤' },
  { id: 'playful', label: 'Playfulness', emoji: '😜' },
  { id: 'connection', label: 'Connection', emoji: '💞' },
];
const TONE_KEYS = ['sweet', 'tease', 'bold', 'mystery', 'funny', 'shy'];
const TONE_FX = {
  sweet: { connection: 3, trust: 2 },
  tease: { playful: 3, chemistry: 2 },
  bold: { chemistry: 3, mystery: 1, connection: 1 },
  mystery: { mystery: 3, chemistry: 1 },
  funny: { playful: 3, trust: 1 },
  shy: { trust: 2, mystery: 1, connection: 1 },
  custom: { connection: 2, chemistry: 2 },
};
const INTENSITY_ORDER = ['sweet', 'flirty', 'midnight'];
const MAX_TEXT = 600;

const clampText = (s, max = MAX_TEXT) => (typeof s === 'string' ? s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max) : '');
const other = s => (s === 1 ? 2 : 1);
function hash(str) { let h = 2166136261; for (const c of str) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

// ------------------------------------------------------------------ state
export function newState(id) {
  return {
    v: 1, id,
    players: { 1: null, 2: null },
    intensity: 'flirty',
    phase: 'lobby', ch: 0, si: 0,
    meters: { chemistry: 15, trust: 15, mystery: 10, playful: 15, connection: 15 },
    chStart: null,
    flags: {}, clues: 0,
    styles: { 1: zeroTones(), 2: zeroTones() },
    toneLog: { 1: [], 2: [] },
    guess: { hits: { 1: 0, 2: 0 }, rounds: 0, same: 0 },
    tasks: { 1: { done: 0, pass: 0 }, 2: { done: 0, pass: 0 } },
    texts: {},
    inbox: [],
    rewards: [],
    playlist: [],
    world: {},
    place: null,
    dateHarmony: 0,
    missions: {},
    missionWins: { 1: 0, 2: 0 },
    usedMissions: [],
    finalEnds: {},
    history: [],
    answers: { 1: null, 2: null },
    reveal: null,
    ready: { 1: false, 2: false },
    ending: null,
    lastDeltas: null,
  };
}
function zeroTones() { return { sweet: 0, tease: 0, bold: 0, mystery: 0, funny: 0, shy: 0 }; }

export function setIntensity(state) {
  const a = state.players[1]?.intensity || 'flirty', b = state.players[2]?.intensity || 'flirty';
  // the gentler preference wins, so nobody is pushed further than they want
  state.intensity = INTENSITY_ORDER[Math.min(INTENSITY_ORDER.indexOf(a), INTENSITY_ORDER.indexOf(b))] || 'flirty';
}

// ------------------------------------------------------------------ personalisation
export function styleMode(state, slot) {
  if (state.intensity === 'sweet') return 'light';
  const s = state.styles[slot];
  const n = TONE_KEYS.reduce((a, k) => a + s[k], 0);
  const expr = s.sweet + s.bold + s.shy * 0.5 - s.funny - s.tease * 0.5;
  if (n >= 5 && expr <= -2) return 'light';     // unromantic players get humour, not forced confessions
  if (state.intensity === 'midnight') return 'deep';
  if (n >= 5 && expr >= 4) return 'deep';        // expressive players unlock deeper prompts
  return 'base';
}

export function V(x, state, slot) {
  if (x == null) return '';
  if (typeof x === 'string') return x;
  if (x.clues !== undefined && state.clues >= 3) return x.clues;
  return x[styleMode(state, slot)] ?? x.base ?? '';
}

export function fmt(str, state, slot) {
  if (!str) return '';
  const me = state.players[slot]?.name || 'You', you = state.players[other(slot)]?.name || 'them';
  const p1 = state.players[1]?.name || 'Player 1', p2 = state.players[2]?.name || 'Player 2';
  const place = state.place ? DATE_PLACES[state.place] : null;
  return str
    .replace(/\{place:(\w+)\}/g, (_, k) => (place ? place[k] : ''))
    .replace(/\{me\}/g, me).replace(/\{you\}/g, you)
    .replace(/\{p1\}/g, p1).replace(/\{p2\}/g, p2)
    .replace(/\{p1i\}/g, [...p1][0]?.toUpperCase() || '?').replace(/\{p2i\}/g, [...p2][0]?.toUpperCase() || '?')
    .replace(/\{place\}/g, place ? place.label : 'that place')
    .replace(/\{world\}/g, state.world.world || 'a tiny world of your own')
    .replace(/\{ritual\}/g, state.world.ritual || 'spend the day together');
}
const T = (x, state, slot) => fmt(V(x, state, slot), state, slot);

// ------------------------------------------------------------------ scene list
export function chapterScenes(state, ch = state.ch) {
  const c = CHAPTERS[ch];
  const list = c.scenes.filter(s => !(s.skipIf && state.flags[s.skipIf]));
  list.push({ id: `c${ch + 1}judge`, type: 'judge', title: 'Secret Missions Revealed', time: 'End of chapter', feature: 'Secret Missions' });
  return list;
}
export const currentScene = state => chapterScenes(state)[state.si] || null;

function assignMissions(state) {
  const seed = hash(`${state.id}:${state.ch}`);
  const pool = MISSIONS.map((_, i) => i).filter(i => !state.usedMissions.includes(i));
  const src = pool.length >= 2 ? pool : MISSIONS.map((_, i) => i);
  const a = src[seed % src.length];
  const rest = src.filter(i => i !== a);
  const b = rest[(seed >>> 8) % rest.length];
  state.missions[state.ch] = { 1: a, 2: b };
  state.usedMissions.push(a, b);
}

// ------------------------------------------------------------------ flow
export function startGame(state) {
  setIntensity(state);
  state.ch = 0;
  enterChapter(state);
}

function enterChapter(state) {
  state.phase = 'intro';
  state.si = 0;
  state.chStart = { ...state.meters };
  if (!state.missions[state.ch]) assignMissions(state);
  clearRound(state);
}

function clearRound(state) {
  state.answers = { 1: null, 2: null };
  state.ready = { 1: false, 2: false };
  state.reveal = null;
}

// Both players tapped continue
export function advance(state) {
  if (state.phase === 'intro') { state.phase = 'scene'; clearRound(state); return; }
  if (state.phase === 'reveal') {
    state.si++;
    clearRound(state);
    if (state.si >= chapterScenes(state).length) {
      if (state.ch >= CHAPTERS.length - 1) { finishGame(state); return; }
      chapterRewards(state);
      state.phase = 'chapterEnd';
    } else state.phase = 'scene';
    return;
  }
  if (state.phase === 'chapterEnd') { state.ch++; enterChapter(state); return; }
}

// ------------------------------------------------------------------ answers
export function sanitizeAnswer(scene, a, state, slot) {
  if (!a || typeof a !== 'object') return null;
  switch (scene.type) {
    case 'choice': {
      const opts = choicesFor(scene, slot);
      if (scene.custom && typeof a.custom === 'string') { const t = clampText(a.custom, 220); return t ? { custom: t } : null; }
      return Number.isInteger(a.i) && a.i >= 0 && a.i < opts.length ? { i: a.i } : null;
    }
    case 'guess': {
      const n = scene.opts.length;
      return Number.isInteger(a.mine) && Number.isInteger(a.guess) && a.mine >= 0 && a.mine < n && a.guess >= 0 && a.guess < n ? { mine: a.mine, guess: a.guess } : null;
    }
    case 'write': { const t = clampText(a.text, scene.max || MAX_TEXT); return t ? { text: t } : null; }
    case 'pick': return Number.isInteger(a.i) && a.i >= 0 && a.i < scene.opts.length ? { i: a.i } : null;
    case 'task': return { done: !!a.done };
    case 'lock': { const t = clampText(a.text, 40); return t ? { text: t } : null; }
    case 'judge': return ['yes', 'tried', 'no'].includes(a.verdict) ? { verdict: a.verdict } : null;
    default: return null;
  }
  void state;
}

function choicesFor(scene, slot) { return scene.c || (slot === 1 ? scene.c1 : scene.c2) || []; }

export function bothAnswered(state) { return !!(state.answers[1] && state.answers[2]); }

function addMeters(deltas, fx, k = 1) { for (const [m, v] of Object.entries(fx)) deltas[m] = (deltas[m] || 0) + v * k; }
function logTone(state, slot, tone) {
  if (!TONES[tone]) return;
  if (state.styles[slot][tone] !== undefined) state.styles[slot][tone]++;
  state.toneLog[slot].push(tone);
}
const normWord = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

// Called once both answers are in: applies consequences and stores a neutral reveal record.
export function resolve(state) {
  const scene = currentScene(state);
  const A = state.answers;
  const d = {};
  const r = { sid: scene.id, type: scene.type, ans: { 1: A[1], 2: A[2] }, notes: [] };

  switch (scene.type) {
    case 'choice': {
      const tones = {};
      for (const s of [1, 2]) {
        if (A[s].custom) { tones[s] = 'custom'; addMeters(d, TONE_FX.custom); }
        else {
          const ch = choicesFor(scene, s)[A[s].i];
          tones[s] = ch[0];
          addMeters(d, TONE_FX[ch[0]]);
          logTone(state, s, ch[0]);
          if (ch[2]?.end) state.finalEnds[s] = ch[2].end;
        }
      }
      r.tones = tones;
      r.harmony = tones[1] === tones[2];
      if (r.harmony) { addMeters(d, { connection: 2 }); addMeters(d, TONE_FX[tones[1]] || {}, 0.5); }
      if (scene.clue) {
        const opened = [1, 2].some(s => !A[s].custom && choicesFor(scene, s)[A[s].i][2]?.clue);
        r.clue = opened;
        if (opened && !state.flags[`clue${scene.clue}`]) { state.flags[`clue${scene.clue}`] = true; state.clues++; addMeters(d, { mystery: 4 }); }
      }
      if (scene.date && r.harmony) state.dateHarmony++;
      if (scene.final) for (const s of [1, 2]) if (A[s].custom) state.finalEnds[s] = 'confess';
      break;
    }
    case 'guess': {
      const hit = { 1: A[1].guess === A[2].mine, 2: A[2].guess === A[1].mine };
      for (const s of [1, 2]) { if (hit[s]) { state.guess.hits[s]++; addMeters(d, { chemistry: 2, connection: 2 }); } logTone(state, s, scene.opts[A[s].mine][0]); }
      state.guess.rounds++;
      r.hit = hit;
      r.same = A[1].mine === A[2].mine;
      if (r.same) { state.guess.same++; addMeters(d, { connection: 2 }); }
      if (!hit[1] && !hit[2]) addMeters(d, { playful: 2 });
      break;
    }
    case 'write': {
      state.texts[scene.id] = { 1: A[1].text, 2: A[2].text };
      addMeters(d, { connection: 2, trust: 2 });
      if (scene.letter || scene.vault) {
        for (const s of [1, 2]) state.inbox.push({ id: `${scene.id}-${s}`, from: s, kind: scene.vault ? 'Memory Vault' : scene.letter, text: A[s].text, at: Date.now(), scene: scene.id });
      }
      break;
    }
    case 'pick': {
      const opts = pickOptions(scene);
      const ids = { 1: opts[A[1].i].id, 2: opts[A[2].i].id };
      r.picked = ids;
      r.harmony = ids[1] === ids[2];
      if (r.harmony) addMeters(d, { connection: 3, chemistry: 1 }); else addMeters(d, { playful: 2, mystery: 1 });
      if (scene.kind === 'soundtrack') {
        for (const s of [1, 2]) state.playlist.push({ scene: scene.id, slot: s, id: ids[s] });
        addMeters(d, { playful: 1 });
      } else {
        // fate picks when you disagree (deterministic per room so both see the same)
        const winner = r.harmony ? ids[1] : ids[1 + (hash(state.id + scene.id) % 2)];
        r.result = winner;
        if (scene.kind === 'date') { state.place = winner; if (r.harmony) state.flags.dateMatch = true; }
        else state.world[scene.key] = opts.find(o => o.id === winner).title;
        for (const s of [1, 2]) { const t = opts[A[s].i].tone; if (t) logTone(state, s, t); }
      }
      break;
    }
    case 'task': {
      const locked = scene.requires && !state.flags[scene.requires];
      r.locked = locked;
      if (locked) { addMeters(d, { mystery: 2 }); break; }
      for (const s of [1, 2]) {
        if (A[s].done) { state.tasks[s].done++; addMeters(d, { trust: 2, chemistry: 2 }); }
        else { state.tasks[s].pass++; addMeters(d, { trust: 1 }); }
      }
      r.bothDone = A[1].done && A[2].done;
      if (r.bothDone) addMeters(d, { connection: 3 });
      if (scene.doneFlag && r.bothDone) state.flags[scene.doneFlag] = true;
      if (scene.golden) { state.flags.golden = true; grantCoupleTitle(state); r.reward = 'title'; }
      break;
    }
    case 'lock': {
      r.match = normWord(A[1].text) === normWord(A[2].text) && normWord(A[1].text).length > 0;
      if (r.match) { state.flags[scene.flag] = true; addMeters(d, { connection: 5, mystery: 3 }); }
      else addMeters(d, { playful: 2, mystery: 1 });
      break;
    }
    case 'judge': {
      for (const s of [1, 2]) {
        const v = A[s].verdict; // s judges the partner's mission
        const owner = other(s);
        if (v === 'yes') { state.missionWins[owner]++; addMeters(d, { playful: 2, trust: 2 }); }
        else if (v === 'tried') { state.missionWins[owner] += 0.5; addMeters(d, { playful: 2 }); }
        else addMeters(d, { playful: 1 });
      }
      break;
    }
  }
  // scaled so the meters fill up gradually over all ten chapters
  for (const [m, v] of Object.entries(d)) { d[m] = Math.round(v * 0.55); state.meters[m] = Math.max(0, Math.min(100, state.meters[m] + d[m])); }
  r.deltas = d;
  state.reveal = r;
  state.lastDeltas = d;
  state.history.push({ sid: scene.id, type: scene.type, tones: r.tones || null, harmony: !!r.harmony, hit: r.hit || null, match: r.match ?? null });
  if (state.history.length > 120) state.history.shift();
  state.phase = 'reveal';
  state.ready = { 1: false, 2: false };
}

export function pickOptions(scene) {
  if (scene.kind === 'soundtrack') return scene.opts.map(id => { const s = SOUNDTRACK_BY_ID[id]; return { id, emoji: s.emoji, title: s.title, sub: s.songs.join(' · '), mood: s.mood }; });
  if (scene.kind === 'date') return scene.opts.map(id => ({ id, emoji: DATE_PLACES[id].emoji, title: DATE_PLACES[id].label }));
  return scene.opts.map(([tone, title], i) => ({ id: `${scene.key}${i}`, tone, title, emoji: TONES[tone].emoji }));
}

// ------------------------------------------------------------------ rewards
const FLOWERS = { sweet: ['🌹', 'roses'], tease: ['🌷', 'tulips'], bold: ['🌺', 'hibiscus'], mystery: ['🥀', 'dark roses'], funny: ['🌻', 'sunflowers'], shy: ['🌸', 'cherry blossoms'] };
const MOOD_NAMES = { ache: 'Slow Burn', drive: 'Midnight Drives', soft: 'Soft Hours', danger: 'Dangerous Daydreams', golden: 'Golden Hour' };
const TITLE_ADJ = { sweet: 'Softest', tease: 'Shameless', bold: 'Reckless', mystery: 'Midnight', funny: 'Chaotic', shy: 'Secret' };
const TITLE_NOUN = { sweet: 'Sweethearts', tease: 'Menaces', bold: 'Wildfires', mystery: 'Conspirators', funny: 'Gremlins', shy: 'Stargazers' };

const topTones = (t, n) => TONE_KEYS.slice().sort((a, b) => t[b] - t[a] || TONE_KEYS.indexOf(a) - TONE_KEYS.indexOf(b)).slice(0, n);
const combined = state => { const t = zeroTones(); for (const s of [1, 2]) for (const k of TONE_KEYS) t[k] += state.styles[s][k]; return t; };

function addReward(state, rw) {
  if (state.rewards.some(x => x.id === rw.id)) state.rewards = state.rewards.filter(x => x.id !== rw.id);
  state.rewards.push({ ch: state.ch + 1, ...rw });
}

function grantCoupleTitle(state) {
  const [a, b] = topTones(combined(state), 2);
  const title = `The ${TITLE_ADJ[a]} ${TITLE_NOUN[b === a ? 'shy' : b]}`;
  addReward(state, { id: 'title', emoji: '👑', title: 'Couple Title', body: `By order of the Golden Envelope, {p1} & {p2} are now officially known as **${title}**.` });
  state.coupleTitle = title;
}

function playlistReward(state) {
  const counts = {};
  for (const p of state.playlist) counts[p.id] = (counts[p.id] || 0) + 1;
  const ranked = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
  const name = ranked.length > 1 ? `${MOOD_NAMES[ranked[0]]} & ${MOOD_NAMES[ranked[1]]}` : MOOD_NAMES[ranked[0]] || 'Soft Hours';
  const songs = [...new Set(state.playlist.map(p => SOUNDTRACK_BY_ID[p.id].songs[p.slot - 1]))];
  addReward(state, { id: 'playlist', emoji: '🎧', title: 'Your Playlist Theme', body: `**“${name}”** — a playlist for {p1} & {p2}.\n${songs.map(s => `♪ ${s}`).join('\n')}` });
}

function chapterRewards(state) {
  const ch = state.ch + 1;
  if (ch === 2) {
    const per = {};
    for (const s of [1, 2]) {
      const from = other(s);
      const tops = topTones(state.styles[from], 3).filter(k => state.styles[from][k] > 0);
      const f = (tops.length ? tops : ['sweet', 'funny']).map(k => FLOWERS[k]);
      per[s] = `${f.map(x => x[0]).join('')}\nA bouquet from {you}: ${f.map(x => x[1]).join(', ')} — one flower for every answer that made you smile.`;
    }
    addReward(state, { id: 'bouquet', emoji: '💐', title: 'Virtual Bouquet', perSlot: per });
  }
  if (ch === 4) playlistReward(state);
  if (ch === 7 && state.place) {
    const p = DATE_PLACES[state.place];
    addReward(state, { id: 'invite', emoji: '🎟️', title: 'Special Date Invitation', body: `ADMIT TWO — {p1} & {p2}\n${p.emoji} ${p.label}\nValid: the first night you're finally in the same city. No expiry date.` });
  }
  if (ch === 8) {
    const place = state.place ? DATE_PLACES[state.place].label.toLowerCase() : 'midnight';
    const song = state.playlist.length ? SOUNDTRACK_BY_ID[state.playlist[state.playlist.length - 1].id].songs[0] : 'a song only they knew';
    addReward(state, {
      id: 'story', emoji: '📖', title: 'A Secret Romantic Story',
      body: `Once, in ${(state.world.world || 'a tiny world of their own').replace(/^A /, 'a ')}, there lived {p1} and {p2}. Every Sunday they would ${state.world.ritual || 'spend the day together'}. People said they were too different to work — and they were right about the different part. On the night of their ${place} date, “${song}” was playing, and neither of them noticed the rest of the world had gone quiet. They kept the drafts. They kept the key. They kept each other.`,
    });
  }
}

function loveLetter(state) {
  const pick = (s, ids) => ids.map(id => state.texts[id]?.[s]).filter(Boolean);
  const ids = ['c1s4', 'c2s4', 'c5s2', 'c8s2', 'c9s3', 'c10s3'];
  const body = [1, 2].map(s => {
    const parts = pick(s, ids);
    const name = state.players[s]?.name, to = state.players[other(s)]?.name;
    return `**From ${name}, to ${to}:**\n${parts.length ? parts.map(p => `“${p}”`).join('\n') : '“…”'}`;
  }).join('\n\n');
  addReward(state, { id: 'letter', emoji: '💌', title: 'Your Personalised Love Letter', body: `A letter written entirely in your own words — you just didn't know you were writing it.\n\n${body}` });
}

// ------------------------------------------------------------------ ending
export function computeEnding(state) {
  const t = combined(state);
  const total = TONE_KEYS.reduce((a, k) => a + t[k], 0) || 1;
  const f = k => (t[k] / total) * 12;
  const ends = [state.finalEnds[1], state.finalEnds[2]];
  const cnt = k => ends.filter(e => e === k).length;

  // the "unexpected romantic": jokes early, romance late
  let hero = null;
  for (const s of [1, 2]) {
    const log = state.toneLog[s];
    if (log.length < 10) continue;
    const early = log.slice(0, Math.floor(log.length / 2)), late = log.slice(-Math.ceil(log.length * 0.3));
    const fr = (arr, ks) => arr.filter(x => ks.includes(x)).length / arr.length;
    if (fr(early, ['funny', 'tease']) >= 0.5 && fr(late, ['sweet', 'bold', 'shy']) >= 0.5 && ['confess', 'date', 'letter', 'stay'].includes(state.finalEnds[s])) hero = s;
  }

  const scores = {
    hidden: state.clues >= 3 && state.flags.lock9 ? 100 : -1,
    unexpected: hero ? 9 : -1,
    confession: cnt('confess') * 4 + f('bold') + state.meters.connection / 40,
    date: (state.flags.dateMatch ? 3 : 0) + state.dateHarmony * 1.2 + cnt('date') * 4,
    crime: state.clues * 1.2 + f('mystery') + f('bold') * 0.5 + cnt('stay') * 1.5,
    softest: f('sweet') + f('shy') + cnt('stay') * 2.5 + cnt('letter'),
    letter: cnt('letter') * 5.5 + f('shy') * 0.9,
    teasing: f('tease') + f('funny') + cnt('tease') * 4,
  };
  const order = ['hidden', 'unexpected', 'confession', 'date', 'crime', 'softest', 'letter', 'teasing'];
  let best = order[0];
  for (const k of order) if (scores[k] > scores[best]) best = k;
  return { key: best, hero, scores };
}

function finishGame(state) {
  const e = computeEnding(state);
  if (!state.flags.golden) grantCoupleTitle(state);
  playlistReward(state);
  loveLetter(state);
  state.ending = { key: e.key, hero: e.hero };
  state.phase = 'ending';
  clearRound(state);
}

// ------------------------------------------------------------------ views (per player)
const choiceView = (opts, state, slot) => opts.map(([tone, text], i) => ({ i, tone, emoji: TONES[tone].emoji, text: T(text, state, slot) }));

export function scenePayload(state, slot) {
  const scene = currentScene(state);
  if (!scene) return null;
  const base = {
    id: scene.id, type: scene.type, title: T(scene.title, state, slot), time: scene.time || '', feature: scene.feature || null,
    envelope: scene.envelope || null, index: state.si, count: chapterScenes(state).length,
    text: T(scene.text, state, slot), perspective: T(slot === 1 ? scene.p1 : scene.p2, state, slot),
    midnight: !!CHAPTERS[state.ch].midnight && state.intensity !== 'sweet',
  };
  switch (scene.type) {
    case 'choice': return { ...base, choices: choiceView(choicesFor(scene, slot), state, slot), custom: !!scene.custom };
    case 'guess': return { ...base, q: T(scene.q, state, slot), gq: T(scene.gq, state, slot), opts: choiceView(scene.opts, state, slot) };
    case 'write': return { ...base, prompt: T(scene.prompt, state, slot), placeholder: fmt(scene.placeholder || '', state, slot), max: scene.max || MAX_TEXT };
    case 'pick': return { ...base, kind: scene.kind, opts: pickOptions(scene).map(o => ({ ...o, title: fmt(o.title, state, slot) })) };
    case 'task': {
      const locked = !!(scene.requires && !state.flags[scene.requires]);
      return { ...base, locked, challenge: locked ? '' : T(scene.challenge, state, slot), requires: scene.requires || null };
    }
    case 'lock': return { ...base, prompt: T(scene.prompt, state, slot), hint: scene.hint || '' };
    case 'judge': {
      const owner = other(slot);
      const mi = state.missions[state.ch]?.[owner];
      return { ...base, partner: state.players[owner]?.name, mission: mi != null ? fmt(MISSIONS[mi], state, owner) : '' };
    }
    default: return base;
  }
}

function pairLine(r, state) {
  const [t1, t2] = [r.tones[1], r.tones[2]];
  const n1 = state.players[1].name, n2 = state.players[2].name;
  if (t1 === 'custom' || t2 === 'custom') {
    const who = t1 === 'custom' && t2 === 'custom' ? `${n1} and ${n2} both` : t1 === 'custom' ? n1 : n2;
    return `${who} went completely off-script. Nocturne loves that.`;
  }
  const [a, b] = [t1, t2].sort();
  const lines = PAIR_LINES[`${a}|${b}`] || [''];
  const line = lines[hash(state.id + r.sid) % lines.length];
  const nameA = t1 === a ? n1 : n2, nameB = nameA === n1 ? n2 : n1;
  return line.replace(/\{A\}/g, nameA).replace(/\{B\}/g, nameB);
}

export function revealPayload(state, slot) {
  const r = state.reveal;
  if (!r) return null;
  const scene = chapterScenes(state).find(s => s.id === r.sid) || currentScene(state);
  const me = slot, them = other(slot);
  const you = state.players[them]?.name || 'them';
  const out = { type: r.type, title: T(scene.title, state, slot), deltas: r.deltas, lines: [], mine: null, theirs: null, badges: [] };
  const choiceText = (s) => {
    const a = r.ans[s];
    if (a.custom) return { emoji: '✍️', text: `“${a.custom}”`, tone: 'custom' };
    const c = choicesFor(scene, s)[a.i];
    return { emoji: TONES[c[0]].emoji, text: T(c[1], state, s), tone: c[0] };
  };
  switch (r.type) {
    case 'choice': {
      out.mine = choiceText(me); out.theirs = choiceText(them);
      out.lines.push(pairLine(r, state));
      if (scene.after) {
        if (scene.clue) out.lines.push(fmt(r.clue ? scene.after.clue : scene.after.noclue, state, slot));
        else out.lines.push(fmt(r.harmony ? scene.after.same : scene.after.mixed, state, slot));
      }
      if (r.harmony) out.badges.push('💞 In sync');
      if (r.clue) out.badges.push(`🗺️ Map piece ${scene.clue}/3`);
      break;
    }
    case 'guess': {
      const o = scene.opts;
      out.mine = { emoji: TONES[o[r.ans[me].mine][0]].emoji, text: o[r.ans[me].mine][1], label: 'Your answer' };
      out.theirs = { emoji: TONES[o[r.ans[them].mine][0]].emoji, text: o[r.ans[them].mine][1], label: `${you}'s answer` };
      out.guesses = {
        mine: { text: o[r.ans[me].guess][1], hit: r.hit[me] },
        theirs: { text: o[r.ans[them].guess][1], hit: r.hit[them] },
      };
      out.lines.push(r.hit[me] && r.hit[them] ? `You read each other perfectly. Both guesses right! 🎯`
        : r.hit[me] ? `You guessed ${you} right — they didn't quite guess you. Mysterious of you. 😏`
          : r.hit[them] ? `${you} read you like a book. You… did not read them. Yet. 📖`
            : `Neither of you guessed right — which means you both still have things to discover. 🔍`);
      if (r.same) out.lines.push('And you gave the exact same answer. 💞');
      if (r.hit[me]) out.badges.push('🎯 You guessed right');
      break;
    }
    case 'write': {
      out.mine = { text: r.ans[me].text }; out.theirs = { text: r.ans[them].text };
      out.lines.push(scene.vault ? '🗝️ Both memories are now locked in your Memory Vault.' : `💌 Both letters are saved in your Secret Inbox.`);
      break;
    }
    case 'pick': {
      const opts = pickOptions(scene);
      const ov = id => opts.find(o => o.id === id);
      out.mine = { ...ov(r.picked[me]) }; out.theirs = { ...ov(r.picked[them]) };
      if (scene.kind === 'soundtrack') {
        out.lines.push(r.harmony ? `Same soundtrack. Your hearts are on the same frequency. 🎧` : `Two different songs — so tonight's playlist gets both. 🎶`);
        out.music = r.harmony ? r.picked[me] : r.picked[1 + (hash(state.id + r.sid) % 2)];
      } else if (scene.kind === 'date') {
        const p = DATE_PLACES[r.result];
        out.lines.push(r.harmony ? `You both chose the ${p.label}. The night is already perfect. 🌙` : `You chose differently, so fate flipped a coin… ${p.emoji} **The ${p.label}** it is.`);
        out.result = { emoji: p.emoji, title: p.label };
      } else {
        const res = opts.find(o => o.id === r.result);
        out.lines.push(r.harmony ? `You built the same thing. That's either fate or very good taste. 🏡` : `Fate stitched your world together: **${fmt(res.title, state, slot)}**.`);
        out.result = res;
      }
      if (r.harmony) out.badges.push('💞 Same choice');
      break;
    }
    case 'task': {
      if (r.locked) {
        out.lines.push(`🔒 The golden envelope stays sealed — you both needed to finish ${scene.requires === 'red4' ? 'the Red Envelope in Chapter 4' : 'tonight’s Purple Envelope'}. It will find you again.`);
        break;
      }
      out.mine = { text: r.ans[me].done ? 'Done ✅' : 'Passed 🙈' }; out.theirs = { text: r.ans[them].done ? 'Done ✅' : 'Passed 🙈' };
      out.lines.push(r.bothDone ? `Both seals broken. ✨ That took courage — Nocturne is impressed.` : r.ans[me].done || r.ans[them].done ? `One of you did it, one of you passed — passing is always allowed. No penalties, only stories.` : `You both passed. That's okay — some envelopes are better saved for later. 🤍`);
      if (scene.doneFlag && r.bothDone) out.lines.push(scene.doneFlag === 'red4' ? '💛 Something golden will open later…' : '💛 The golden envelope heard that.');
      if (r.reward === 'title') out.lines.push(`👑 You've unlocked your Couple Title: **${state.coupleTitle}**. Find it in your Treasures.`);
      break;
    }
    case 'lock': {
      out.mine = { text: r.ans[me].text }; out.theirs = { text: r.ans[them].text };
      out.lines.push(r.match ? `🔓 *Click.* Same word. The lock opens like it was waiting for you.` : `The lock stays shut… but honestly? Both words are true.`);
      if (r.match) out.badges.push('🔓 Unlocked');
      break;
    }
    case 'judge': {
      const mm = state.missions[state.ch];
      const label = v => ({ yes: 'Mission accomplished ✅', tried: 'They tried — adorably 🥹', no: 'Not this time ❌' }[v]);
      out.mine = { label: 'Your mission', text: fmt(MISSIONS[mm[me]], state, me), verdict: label(r.ans[them].verdict) };
      out.theirs = { label: `${you}'s mission`, text: fmt(MISSIONS[mm[them]], state, them), verdict: label(r.ans[me].verdict) };
      out.lines.push('🎭 Secret missions revealed. New ones arrive next chapter.');
      break;
    }
  }
  return out;
}

export function dashboard(state, slot) {
  return {
    meters: METERS.map(m => ({ ...m, value: state.meters[m.id], delta: state.chStart ? state.meters[m.id] - state.chStart[m.id] : 0 })),
    chapter: state.ch + 1, chapters: CHAPTERS.length, chapterTitle: CHAPTERS[state.ch].title,
    scene: Math.min(state.si + 1, chapterScenes(state).length), scenes: chapterScenes(state).length,
    progress: Math.round(((state.ch + (state.phase === 'chapterEnd' ? 1 : state.si / chapterScenes(state).length)) / CHAPTERS.length) * 100),
    clues: state.clues,
    title: state.coupleTitle || null,
    guessHits: state.guess.hits[slot], guessRounds: state.guess.rounds,
  };
}

export function publicInfo() {
  return { roles: ROLES, intensity: INTENSITY, envelopes: ENVELOPES, soundtracks: SOUNDTRACKS, chapters: CHAPTERS.map(c => ({ title: c.title })) };
}

export function chapterView(state, slot) {
  const c = CHAPTERS[state.ch];
  const mi = state.missions[state.ch]?.[slot];
  return { n: state.ch + 1, title: c.title, tagline: c.tagline, intro: fmt(c.intro, state, slot), midnight: !!c.midnight && state.intensity !== 'sweet', mission: mi != null ? fmt(MISSIONS[mi], state, slot) : null };
}

export function rewardsView(state, slot) {
  return state.rewards.map(r => ({ id: r.id, ch: r.ch, emoji: r.emoji, title: r.title, body: fmt(r.perSlot ? r.perSlot[slot] : r.body, state, slot) }));
}

export function endingView(state, slot) {
  if (!state.ending) return null;
  const e = ENDINGS[state.ending.key];
  const hero = state.ending.hero ? state.players[state.ending.hero].name : '';
  const otherName = state.ending.hero ? state.players[other(state.ending.hero)].name : '';
  const text = fmt(e.text, state, slot).replace(/\{hero\}/g, hero).replace(/\{other\}/g, otherName);
  const allEndings = Object.entries(ENDINGS).map(([k, v]) => ({ key: k, title: v.title, emoji: v.emoji, got: k === state.ending.key }));
  return {
    key: state.ending.key, title: e.title, emoji: e.emoji, text,
    stats: { guessHits: state.guess.hits, guessRounds: state.guess.rounds, clues: state.clues, missions: state.missionWins, tasks: state.tasks, title: state.coupleTitle },
    allEndings,
  };
}

// ------------------------------------------------------------------ save codes
// Everything needed to continue the story — works even if the server forgot the room.
export function snapshot(state) {
  let { ch, si, phase } = state;
  if (phase === 'reveal') {
    si++;
    if (si >= chapterScenes(state).length) { phase = ch >= CHAPTERS.length - 1 ? 'ending' : 'chapterEnd'; si = 0; }
    else phase = 'scene';
  }
  if (phase === 'lobby') phase = 'lobby';
  const keep = ['id', 'players', 'intensity', 'meters', 'chStart', 'flags', 'clues', 'styles', 'toneLog', 'guess', 'tasks', 'texts', 'inbox', 'rewards', 'playlist', 'world', 'place', 'dateHarmony', 'missions', 'missionWins', 'usedMissions', 'finalEnds', 'coupleTitle', 'ending'];
  const o = { v: 1, ch, si, phase, at: Date.now() };
  for (const k of keep) o[k] = state[k];
  return 'AOF1.' + Buffer.from(JSON.stringify(o), 'utf8').toString('base64url');
}

export function restoreSnapshot(code) {
  if (typeof code !== 'string' || !code.startsWith('AOF1.') || code.length > 120000) return null;
  let o;
  try { o = JSON.parse(Buffer.from(code.slice(5), 'base64url').toString('utf8')); } catch { return null; }
  if (!o || o.v !== 1 || typeof o.id !== 'string' || !/^[A-Z0-9]{6}$/.test(o.id)) return null;
  const s = newState(o.id);
  const num = (v, d, lo = 0, hi = 1e6) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  for (const slot of [1, 2]) {
    const p = o.players?.[slot];
    s.players[slot] = p && typeof p.name === 'string' ? { name: clampText(p.name, 14) || `Player ${slot}`, intensity: INTENSITY[p.intensity] ? p.intensity : 'flirty' } : null;
  }
  if (!s.players[1] || !s.players[2]) return null;
  s.intensity = INTENSITY[o.intensity] ? o.intensity : 'flirty';
  s.ch = num(o.ch, 0, 0, CHAPTERS.length - 1);
  for (const m of METERS) s.meters[m.id] = num(o.meters?.[m.id], 15, 0, 100);
  s.chStart = o.chStart && typeof o.chStart === 'object' ? Object.fromEntries(METERS.map(m => [m.id, num(o.chStart[m.id], s.meters[m.id], 0, 100)])) : { ...s.meters };
  if (o.flags && typeof o.flags === 'object') for (const [k, v] of Object.entries(o.flags)) if (/^[a-z0-9]{1,12}$/i.test(k)) s.flags[k] = !!v;
  s.clues = num(o.clues, 0, 0, 3);
  for (const slot of [1, 2]) {
    for (const k of TONE_KEYS) s.styles[slot][k] = num(o.styles?.[slot]?.[k], 0, 0, 999);
    s.toneLog[slot] = Array.isArray(o.toneLog?.[slot]) ? o.toneLog[slot].filter(t => TONES[t]).slice(-200) : [];
    s.tasks[slot] = { done: num(o.tasks?.[slot]?.done, 0, 0, 99), pass: num(o.tasks?.[slot]?.pass, 0, 0, 99) };
    s.guess.hits[slot] = num(o.guess?.hits?.[slot], 0, 0, 99);
    s.missionWins[slot] = num(o.missionWins?.[slot], 0, 0, 99);
    if (['confess', 'tease', 'letter', 'date', 'stay'].includes(o.finalEnds?.[slot])) s.finalEnds[slot] = o.finalEnds[slot];
  }
  s.guess.rounds = num(o.guess?.rounds, 0, 0, 99); s.guess.same = num(o.guess?.same, 0, 0, 99);
  if (o.texts && typeof o.texts === 'object') for (const [k, v] of Object.entries(o.texts)) if (/^c\d+s\d+$/.test(k)) s.texts[k] = { 1: clampText(v?.[1]), 2: clampText(v?.[2]) };
  if (Array.isArray(o.inbox)) s.inbox = o.inbox.slice(-200).map(l => ({ id: clampText(String(l.id), 40), from: l.from === 2 ? 2 : 1, kind: clampText(l.kind, 40) || 'Letter', text: clampText(l.text), at: num(l.at, Date.now()), scene: l.scene ? clampText(String(l.scene), 12) : undefined }));
  if (Array.isArray(o.rewards)) s.rewards = o.rewards.slice(0, 20).filter(r => r && typeof r.id === 'string').map(r => ({ id: clampText(r.id, 20), ch: num(r.ch, 1, 1, 10), emoji: clampText(r.emoji, 8), title: clampText(r.title, 60), body: clampText(r.body, 4000), perSlot: r.perSlot ? { 1: clampText(r.perSlot[1], 1000), 2: clampText(r.perSlot[2], 1000) } : undefined }));
  if (Array.isArray(o.playlist)) s.playlist = o.playlist.filter(p => SOUNDTRACK_BY_ID[p?.id]).slice(-30).map(p => ({ scene: clampText(String(p.scene), 12), slot: p.slot === 2 ? 2 : 1, id: p.id }));
  if (o.world && typeof o.world === 'object') for (const k of ['world', 'ritual']) if (o.world[k]) s.world[k] = clampText(o.world[k], 120);
  s.place = DATE_PLACES[o.place] ? o.place : null;
  s.dateHarmony = num(o.dateHarmony, 0, 0, 10);
  if (o.missions && typeof o.missions === 'object') for (const [k, v] of Object.entries(o.missions)) { const ci = +k; if (ci >= 0 && ci < 10) s.missions[ci] = { 1: num(v?.[1], 0, 0, MISSIONS.length - 1), 2: num(v?.[2], 1, 0, MISSIONS.length - 1) }; }
  s.usedMissions = Array.isArray(o.usedMissions) ? o.usedMissions.filter(n => Number.isInteger(n) && n >= 0 && n < MISSIONS.length).slice(-40) : [];
  if (typeof o.coupleTitle === 'string') s.coupleTitle = clampText(o.coupleTitle, 60);
  const phase = ['lobby', 'intro', 'scene', 'chapterEnd', 'ending'].includes(o.phase) ? o.phase : 'intro';
  s.phase = phase;
  s.si = num(o.si, 0, 0, 20);
  if (phase === 'scene' && s.si >= chapterScenes(s).length) { s.si = 0; s.phase = 'intro'; }
  if (phase === 'chapterEnd') chapterRewards(s);
  if (phase === 'ending') { if (o.ending && ENDINGS[o.ending.key]) s.ending = { key: o.ending.key, hero: [1, 2].includes(o.ending.hero) ? o.ending.hero : null }; else finishGame(s); }
  if (!s.missions[s.ch]) assignMissions(s);
  return s;
}

export function letterFromPlayer(state, slot, kind, text) {
  const t = clampText(text, MAX_TEXT);
  const k = ['Anonymous compliment', 'Secret confession', 'A question', 'Mysterious invitation', 'Letter'].includes(kind) ? kind : 'Letter';
  if (!t) return null;
  const l = { id: `L${Date.now().toString(36)}${slot}`, from: slot, kind: k, text: t, at: Date.now(), free: true };
  state.inbox.push(l);
  if (state.inbox.length > 200) state.inbox.shift();
  return l;
}
