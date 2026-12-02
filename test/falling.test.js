// Two headless players play The Art of Falling from start to ending against the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { startServer } from '../server/app.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));

class FBot {
  constructor(url, name, intensity = 'flirty', strategy = 'default') {
    Object.assign(this, { url, name, intensity, strategy, msgs: [], waiters: [], state: null, events: [], leaks: [], auto: false, answers: 0 });
  }
  connect(sid) {
    return new Promise((res, rej) => {
      this.ws = new WebSocket(this.url);
      this.ws.on('open', () => this.send({ t: 'hello', sid, name: this.name, intensity: this.intensity }));
      this.ws.on('message', d => this.onMsg(JSON.parse(d)));
      this.ws.on('error', rej);
      this.wait(m => m.t === 'welcome').then(m => { this.sid = m.sid; res(m); }, rej);
    });
  }
  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  onMsg(m) {
    this.msgs.push(m);
    if (m.t === 'state') {
      if (!this.state || m.v > this.state.v || m.id !== this.state.id) this.state = m;
      // secrecy: while I'm waiting, the partner's secret words must never be in what I receive
      if (m.phase === 'scene' && this.partnerSecret && JSON.stringify(m).includes(this.partnerSecret())) this.leaks.push(m.scene?.id);
      if (this.auto) this.play(m);
    }
    if (m.t === 'ev') this.events.push(m);
    for (const w of [...this.waiters]) if (w.p(m)) { this.waiters = this.waiters.filter(x => x !== w); clearTimeout(w.t); w.r(m); }
  }
  wait(p, ms = 5000, label = '') {
    return new Promise((r, j) => {
      const w = { p, r, t: setTimeout(() => { this.waiters = this.waiters.filter(x => x !== w); j(new Error(`${this.name} timeout ${label} (phase ${this.state?.phase} ${this.state?.scene?.id || ''})`)); }, ms) };
      this.waiters.push(w);
    });
  }
  waitState(p, ms = 5000, label = '') { return this.state && p(this.state) ? Promise.resolve(this.state) : this.wait(m => m.t === 'state' && p(m), ms, label); }
  answerFor(sc) {
    const k = this.answers++;
    const romantic = this.strategy === 'romantic', joker = this.strategy === 'joker';
    const toneIdx = (opts, pref) => { const i = opts.findIndex(o => pref.includes(o.tone)); return i >= 0 ? i : k % opts.length; };
    switch (sc.type) {
      case 'choice': return romantic ? { i: toneIdx(sc.choices, ['sweet', 'bold']) } : joker ? { i: toneIdx(sc.choices, ['funny', 'tease']) } : (k % 7 === 3 && sc.custom ? { custom: `my own words ${k}` } : { i: k % sc.choices.length });
      case 'guess': return { mine: k % sc.opts.length, guess: (k + 1) % sc.opts.length };
      case 'write': return { text: `SECRET-${this.name}-${sc.id}` };
      case 'pick': return { i: sc.kind === 'date' ? 1 : k % sc.opts.length };
      case 'task': return { done: true };
      case 'lock': return { text: 'Home!' };
      case 'judge': return { verdict: k % 2 ? 'yes' : 'tried' };
      default: return {};
    }
  }
  play(m) {
    if (m.phase === 'scene' && !m.answered && m.scene && this.lastAnswered !== m.scene.id + m.dash.chapter) {
      this.lastAnswered = m.scene.id + m.dash.chapter;
      this.lastScene = m.scene;
      setTimeout(() => this.send({ t: 'answer', sid: m.scene.id, a: this.answerFor(m.scene) }), 35);
    } else if (['intro', 'reveal', 'chapterEnd'].includes(m.phase) && !m.ready.me && this.lastNext !== `${m.phase}${m.v}`) {
      this.lastNext = `${m.phase}${m.v}`;
      setTimeout(() => this.send({ t: 'next', phase: m.phase }), 35);
    }
  }
  kill() { try { this.ws.terminate(); } catch {} }
}

async function withServer(fn) {
  const srv = await startServer({ port: 0, host: '127.0.0.1', log: () => {} });
  try { await fn(srv, `ws://127.0.0.1:${srv.port}/fws`); } finally { await srv.close(); }
}

async function pairUp(url, o1 = {}, o2 = {}) {
  const a = new FBot(url, o1.name || 'Ari', o1.intensity, o1.strategy); await a.connect();
  const b = new FBot(url, o2.name || 'Mira', o2.intensity, o2.strategy); await b.connect();
  a.send({ t: 'create' });
  const s = await a.waitState(m => m.id);
  b.send({ t: 'join', id: s.id });
  await b.waitState(m => m.players[2]?.name === b.name);
  await a.waitState(m => !!m.players[2]);
  a.partnerSecret = () => `SECRET-${b.name}-${a.state?.scene?.id}`;
  b.partnerSecret = () => `SECRET-${a.name}-${b.state?.scene?.id}`;
  return { a, b, id: s.id };
}

test('lobby: game id, roles, gentler intensity wins, third player refused', async () => {
  await withServer(async (srv, url) => {
    const { a, b, id } = await pairUp(url, { intensity: 'midnight' }, { intensity: 'sweet' });
    assert.match(id, /^[A-Z0-9]{6}$/);
    assert.equal(a.state.slot, 1); assert.equal(b.state.slot, 2);
    assert.equal(a.state.intensity, 'sweet', 'the gentler choice is used');
    const c = new FBot(url, 'Zed'); await c.connect();
    c.send({ t: 'join', id });
    assert.equal((await c.wait(m => m.t === 'err')).code, 'FULL');
    c.send({ t: 'join', id: 'nope' });
    assert.equal((await c.wait(m => m.t === 'err' && m.code === 'BAD_ID')).code, 'BAD_ID');
    a.send({ t: 'ready', v: true });
    await sleep(100);
    assert.equal(a.state.phase, 'lobby', 'needs both players ready');
    b.send({ t: 'ready', v: true });
    const intro = await a.waitState(m => m.phase === 'intro');
    assert.equal(intro.chapter.n, 1);
    assert.ok(intro.chapter.mission, 'secret mission given');
    const bi = await b.waitState(m => m.phase === 'intro');
    assert.notEqual(bi.chapter.mission, intro.chapter.mission, 'different missions');
    [a, b, c].forEach(x => x.kill());
  });
});

test('secret answers stay sealed until both answer, then both are revealed', async () => {
  await withServer(async (srv, url) => {
    const { a, b } = await pairUp(url);
    a.send({ t: 'ready', v: true }); b.send({ t: 'ready', v: true });
    await a.waitState(m => m.phase === 'intro'); await b.waitState(m => m.phase === 'intro');
    a.send({ t: 'next', phase: 'intro' }); b.send({ t: 'next', phase: 'intro' });
    const s1 = await a.waitState(m => m.phase === 'scene');
    assert.equal(s1.scene.id, 'c1s1');
    const b1 = await b.waitState(m => m.phase === 'scene');
    assert.notEqual(s1.scene.perspective, b1.scene.perspective, 'each player gets their own perspective');
    assert.notDeepEqual(s1.scene.choices.map(c => c.text), b1.scene.choices.map(c => c.text));
    a.send({ t: 'answer', sid: 'c1s1', a: { i: 2 } });
    const waitB = await b.wait(m => m.t === 'ev' && m.k === 'partnerAnswered');
    assert.ok(waitB);
    const bs = await b.waitState(m => m.partnerAnswered);
    assert.equal(bs.reveal, undefined);
    assert.ok(!JSON.stringify(bs).includes(s1.scene.choices[2].text), "B can't see A's answer yet");
    b.send({ t: 'answer', sid: 'c1s1', a: { custom: 'I only believe in you' } });
    const ra = await a.waitState(m => m.phase === 'reveal');
    assert.equal(ra.reveal.mine.text, s1.scene.choices[2].text);
    assert.equal(ra.reveal.theirs.text, '“I only believe in you”');
    assert.ok(ra.reveal.lines.length >= 2);
    assert.ok(Object.values(ra.reveal.deltas).some(v => v > 0), 'meters move');
    assert.ok(ra.save.startsWith('AOF1.'), 'save code after every important stage');
    // answering twice or for an old scene does nothing
    a.send({ t: 'answer', sid: 'c1s1', a: { i: 0 } });
    await sleep(80);
    assert.equal(a.state.phase, 'reveal');
    a.kill(); b.kill();
  });
});

for (const [label, o1, o2] of [
  ['flirty, mixed styles', {}, {}],
  ['romantic players', { strategy: 'romantic' }, { strategy: 'romantic', intensity: 'midnight' }],
  ['jokers on sweet', { strategy: 'joker', intensity: 'sweet' }, { strategy: 'joker' }],
]) {
  test(`full playthrough to an ending — ${label}`, async () => {
    await withServer(async (srv, url) => {
      const { a, b } = await pairUp(url, o1, o2);
      a.auto = b.auto = true;
      a.send({ t: 'ready', v: true }); b.send({ t: 'ready', v: true });
      // send a free letter and a nudge mid-game
      await a.waitState(m => m.phase === 'scene' && m.dash.chapter === 2, 30000, 'chapter 2');
      a.send({ t: 'letter', kind: 'Mysterious invitation', text: 'Meet me at Platform 0.' });
      await b.wait(m => m.t === 'ev' && m.k === 'letter');
      const end = await a.waitState(m => m.phase === 'ending', 90000, 'ending');
      const endB = await b.waitState(m => m.phase === 'ending', 5000, 'ending B');
      assert.equal(end.ending.key, endB.ending.key, 'same ending for both');
      assert.ok(end.ending.title && end.ending.text.includes('Ari') || end.ending.text.includes('Mira'));
      const ids = end.rewards.map(r => r.id);
      for (const r of ['bouquet', 'playlist', 'invite', 'story', 'title', 'letter']) assert.ok(ids.includes(r), `reward ${r}`);
      const letter = end.rewards.find(r => r.id === 'letter').body;
      assert.ok(letter.includes('SECRET-Ari-c1s4') && letter.includes('SECRET-Mira-c10s3'), 'love letter built from their own words');
      assert.ok(end.inbox.some(l => l.text === 'Meet me at Platform 0.' && l.mine));
      assert.ok(endB.inbox.some(l => l.text === 'Meet me at Platform 0.' && !l.mine));
      assert.deepEqual(a.leaks, []); assert.deepEqual(b.leaks, []);
      console.log(`    ${label}: ending = ${end.ending.title}; meters ${end.dash.meters.map(m => `${m.emoji}${m.value}`).join(' ')}`);
      a.kill(); b.kill();
    });
  });
}

test('server restart: both phones restore the story from their save and keep playing', async () => {
  let save, slotA, id, sidA, sidB;
  await withServer(async (srv, url) => {
    const p = await pairUp(url);
    p.a.auto = p.b.auto = true;
    p.a.send({ t: 'ready', v: true }); p.b.send({ t: 'ready', v: true });
    const st = await p.a.waitState(m => m.phase === 'scene' && m.dash.chapter === 3 && m.scene.index === 2, 40000, 'ch3');
    p.a.auto = p.b.auto = false;
    await sleep(50);
    save = [...p.a.msgs].reverse().find(m => m.save).save;
    slotA = st.slot; id = st.id; sidA = p.a.sid; sidB = p.b.sid;
    p.a.kill(); p.b.kill();
  });
  // brand-new server process: no rooms, no sessions
  await withServer(async (srv, url) => {
    const a = new FBot(url, 'Ari'); const w = await a.connect(sidA);
    assert.equal(w.room, null, 'server forgot everything');
    a.send({ t: 'resume', id, slot: slotA, code: save });
    const ra = await a.waitState(m => m.id === id);
    assert.equal(ra.dash.chapter, 3);
    assert.ok(['scene', 'intro'].includes(ra.phase));
    const b = new FBot(url, 'Mira'); await b.connect(sidB);
    b.send({ t: 'resume', id, slot: 2, code: save });
    await b.waitState(m => m.id === id && m.players[1].connected);
    a.partnerSecret = () => `SECRET-Mira-${a.state?.scene?.id}`;
    a.auto = b.auto = true;
    a.play(a.state); b.play(b.state);
    const end = await a.waitState(m => m.phase === 'ending', 90000, 'ending after restore');
    assert.ok(end.ending.key);
    assert.ok(end.rewards.find(r => r.id === 'letter').body.includes('SECRET-Ari-c1s4'), 'letters written before the restart survive');
    // tampered / junk codes are rejected
    const c = new FBot(url, 'Eve'); await c.connect();
    c.send({ t: 'resume', id: 'ABCDEF', slot: 1, code: 'AOF1.bm9wZQ' });
    assert.equal((await c.wait(m => m.t === 'err')).code, 'BAD_SAVE');
    [a, b, c].forEach(x => x.kill());
  });
});

test('new phone: rejoin your own seat by nickname, but not someone else’s', async () => {
  await withServer(async (srv, url) => {
    const { a, b, id } = await pairUp(url);
    a.send({ t: 'ready', v: true }); b.send({ t: 'ready', v: true });
    await a.waitState(m => m.phase === 'intro');
    b.kill();
    await a.waitState(m => !m.players[2].connected);
    const imposter = new FBot(url, 'Ari'); await imposter.connect();
    imposter.send({ t: 'join', id });
    assert.equal((await imposter.wait(m => m.t === 'err')).code, 'FULL', "Ari is online, can't steal the seat");
    const b2 = new FBot(url, 'mira'); await b2.connect();
    b2.send({ t: 'join', id });
    const st = await b2.waitState(m => m.id === id);
    assert.equal(st.slot, 2);
    assert.equal(st.phase, 'intro');
    [a, imposter, b2].forEach(x => x.kill());
  });
});
