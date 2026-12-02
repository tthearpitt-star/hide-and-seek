// Synthesised sound effects and background music (Web Audio, no files to download).

let ctx = null, master, sfxGain, musicGain;
const state = {
  sound: localStorage.getItem('hs_sound') !== 'off',
  music: localStorage.getItem('hs_music') !== 'off',
  mood: 'menu',
};

export function unlockAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.connect(master);
    musicGain = ctx.createGain(); musicGain.connect(master);
    applyVolumes();
    startMusicLoop();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function applyVolumes() {
  if (!ctx) return;
  sfxGain.gain.setTargetAtTime(state.sound ? 0.8 : 0, ctx.currentTime, 0.02);
  musicGain.gain.setTargetAtTime(state.sound && state.music ? 0.22 : 0, ctx.currentTime, 0.2);
}

export const audioState = state;
export function setSound(on) { state.sound = on; localStorage.setItem('hs_sound', on ? 'on' : 'off'); applyVolumes(); }
export function setMusic(on) { state.music = on; localStorage.setItem('hs_music', on ? 'on' : 'off'); applyVolumes(); }
export function setMood(m) { state.mood = m; }

// ------------------------------------------------------------------ primitives
function env(g, t, a, peak, d, end = 0.0001) {
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(end, t + a + d);
}

function tone(freq, { type = 'sine', at = 0, dur = 0.15, vol = 0.3, slide = 0, pan = 0, out = sfxGain, attack = 0.005 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  env(g, t, attack, vol, dur);
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); node = p; }
  o.connect(g); node.connect(out);
  o.start(t); o.stop(t + attack + dur + 0.05);
}

let noiseBuf = null;
function noise({ at = 0, dur = 0.2, vol = 0.2, freq = 1200, q = 1, type = 'bandpass', pan = 0, out = sfxGain } = {}) {
  if (!ctx) return;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + at;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); env(g, t, 0.01, vol, dur);
  let node = g;
  if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
  s.connect(f); f.connect(g); node.connect(out);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

// ------------------------------------------------------------------ effects
export const sfx = {
  click() { tone(880, { type: 'triangle', dur: 0.06, vol: 0.2 }); tone(1320, { type: 'triangle', at: 0.03, dur: 0.05, vol: 0.12 }); },
  pop() { tone(500, { type: 'sine', dur: 0.12, vol: 0.3, slide: 2.2 }); },
  join() { [523, 659, 784].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.08, dur: 0.18, vol: 0.22 })); },
  leave() { [659, 523, 392].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.08, dur: 0.18, vol: 0.2 })); },
  ready() { tone(660, { type: 'square', dur: 0.08, vol: 0.12 }); tone(990, { type: 'square', at: 0.08, dur: 0.12, vol: 0.12 }); },
  beep(n) { tone(n > 0 ? 660 : 990, { type: 'square', dur: n > 0 ? 0.12 : 0.35, vol: 0.16 }); },
  tick() { tone(1800, { type: 'square', dur: 0.025, vol: 0.06 }); },
  go() { noise({ dur: 0.5, vol: 0.25, freq: 600, q: 0.6, type: 'lowpass' }); [523, 784, 1046].forEach((f, i) => tone(f, { type: 'sawtooth', at: i * 0.06, dur: 0.25, vol: 0.1 })); },
  whoosh() { noise({ dur: 0.35, vol: 0.25, freq: 900, q: 0.7 }); },
  door(open, pan = 0, vol = 1) {
    tone(open ? 220 : 320, { type: 'sawtooth', dur: 0.25, vol: 0.05 * vol, slide: open ? 1.6 : 0.6, pan });
    noise({ at: open ? 0.2 : 0.15, dur: 0.08, vol: 0.3 * vol, freq: 300, q: 1, pan });
  },
  rustle(pan = 0, vol = 1) { for (let i = 0; i < 4; i++) noise({ at: i * 0.07, dur: 0.09, vol: 0.18 * vol, freq: 2500 + Math.random() * 2000, q: 2, pan }); },
  search() { for (let i = 0; i < 5; i++) noise({ at: i * 0.12, dur: 0.1, vol: 0.2, freq: 800 + Math.random() * 1500, q: 1.5 }); tone(300, { type: 'triangle', at: 0.5, dur: 0.1, vol: 0.15 }); },
  empty() { tone(392, { type: 'triangle', dur: 0.15, vol: 0.2 }); tone(330, { type: 'triangle', at: 0.15, dur: 0.25, vol: 0.2 }); },
  miss() { tone(200, { type: 'square', dur: 0.12, vol: 0.1, slide: 0.7 }); },
  denied() { tone(180, { type: 'square', dur: 0.08, vol: 0.08 }); },
  jump() { tone(300, { type: 'sine', dur: 0.18, vol: 0.2, slide: 2.5 }); },
  step() { noise({ dur: 0.04, vol: 0.05, freq: 500, q: 1 }); },
  heartbeat(level) {
    const v = [0.1, 0.18, 0.28, 0.4][level] || 0.1;
    tone(60, { type: 'sine', dur: 0.12, vol: v, slide: 0.7 });
    tone(55, { type: 'sine', at: 0.18, dur: 0.12, vol: v * 0.8, slide: 0.7 });
  },
  giggle(pan = 0, vol = 1) {
    const base = 900 + Math.random() * 200;
    for (let i = 0; i < 6; i++) tone(base * (i % 2 ? 1.25 : 1), { type: 'sine', at: i * 0.075, dur: 0.07, vol: 0.22 * vol, slide: 1.15, pan });
  },
  emote() { tone(1046, { type: 'sine', dur: 0.1, vol: 0.15 }); tone(1318, { type: 'sine', at: 0.08, dur: 0.14, vol: 0.15 }); },
  found() {
    noise({ dur: 0.3, vol: 0.3, freq: 2000, q: 0.5 });
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, { type: 'square', at: 0.05 + i * 0.09, dur: 0.18, vol: 0.12 }));
  },
  survive() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.1, dur: 0.2, vol: 0.2 })); },
  lose() { [392, 370, 349, 330].forEach((f, i) => tone(f, { type: 'triangle', at: i * 0.18, dur: 0.3, vol: 0.18 })); },
  victory() {
    const seq = [523, 523, 523, 659, 784, 659, 784, 1046];
    const times = [0, .12, .24, .36, .6, .84, .96, 1.2];
    seq.forEach((f, i) => { tone(f, { type: 'square', at: times[i], dur: 0.2, vol: 0.12 }); tone(f / 2, { type: 'triangle', at: times[i], dur: 0.22, vol: 0.15 }); });
  },
};

// ------------------------------------------------------------------ music
// A tiny sequencer: cheerful pentatonic loop in the menus, bouncier loop in game, tense in the last seconds.
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const MELODY_A = [0, 2, 4, 2, 5, 4, 2, 1, 0, 2, 4, 5, 7, 5, 4, 2];
const MELODY_B = [4, 4, 5, 7, 5, 4, 2, 0, 2, 4, 2, 1, 0, -1, 0, 2];
const BASS = [0, 0, 5, 5, 3, 3, 4, 4];
let step = 0, nextTime = 0, timer = null;

function startMusicLoop() {
  nextTime = ctx.currentTime + 0.1;
  timer = setInterval(schedule, 60);
}

function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  const mood = state.mood;
  const bpm = mood === 'tense' ? 150 : mood === 'game' ? 124 : 100;
  const stepDur = 60 / bpm / 2;
  while (nextTime < ctx.currentTime + 0.25) {
    const t = nextTime - ctx.currentTime;
    const root = mood === 'tense' ? 57 : 60; // A or C
    const midi = n => 440 * Math.pow(2, (n - 69) / 12);
    const bar = Math.floor(step / 16) % 2;
    const mel = (bar ? MELODY_B : MELODY_A)[step % 16];
    if (mood !== 'silent') {
      if (step % 2 === 0 || mood !== 'menu') {
        const deg = SCALE[(mel + 16) % SCALE.length];
        tone(midi(root + 12 + deg), { type: 'triangle', at: t, dur: stepDur * 0.9, vol: 0.14, out: musicGain });
      }
      if (step % 4 === 0) {
        const b = BASS[Math.floor(step / 4) % BASS.length];
        tone(midi(root - 12 + SCALE[b % SCALE.length]), { type: 'sine', at: t, dur: stepDur * 3, vol: 0.32, out: musicGain });
      }
      if (mood !== 'menu' && step % 2 === 1) noise({ at: t, dur: 0.03, vol: 0.05, freq: 8000, q: 1, type: 'highpass', out: musicGain });
      if (mood === 'tense' && step % 4 === 0) tone(80, { type: 'sine', at: t, dur: 0.1, vol: 0.3, slide: 0.5, out: musicGain });
    }
    nextTime += stepDur;
    step++;
  }
}
