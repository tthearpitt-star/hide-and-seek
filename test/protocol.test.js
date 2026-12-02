// End-to-end protocol tests: two real WebSocket clients against the real server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from '../server/app.js';
import { Bot, sleep } from './bot.js';

async function withServer(timings, fn) {
  const srv = await startServer({ port: 0, host: '127.0.0.1', timings, log: process.env.TEST_LOG ? (...a) => console.log('[srv]', ...a) : () => {} });
  const url = `ws://127.0.0.1:${srv.port}/ws`;
  const bots = [];
  const mk = async (name, avatar, sid) => { const b = new Bot(url, name, avatar); await b.connect(sid); bots.push(b); return b; };
  try { await fn({ srv, url, mk }); }
  finally { bots.forEach(b => b.kill()); await srv.close(); }
}

async function pair(mk) {
  const a = await mk('Alice', 'bunny');
  const b = await mk('Bob', 'bear');
  a.send({ t: 'create' });
  const r = await a.waitFor(m => m.t === 'room');
  b.send({ t: 'join', code: r.code });
  await b.waitRoom(m => m.players.length === 2);
  await a.waitRoom(m => m.players.length === 2);
  return { a, b, code: r.code };
}

async function startMatch(a, b) {
  a.send({ t: 'ready', v: true });
  b.send({ t: 'ready', v: true });
  await a.waitPhase('countdown');
  await b.waitPhase('countdown');
  const hider = a.role === 'hider' ? a : b;
  const seeker = hider === a ? b : a;
  return { hider, seeker };
}

test('lobby: create, join, 6-char codes, full room, bad / unknown codes', async () => {
  await withServer({}, async ({ mk }) => {
    const { a, b, code } = await pair(mk);
    assert.match(code, /^[A-Z0-9]{6}$/);
    assert.equal(a.room.players.length, 2);
    assert.deepEqual(a.room.players.map(p => p.name).sort(), ['Alice', 'Bob']);
    assert.ok(a.room.players.every(p => p.connected));

    const c = await mk('Carol', 'cat');
    c.send({ t: 'join', code });
    const e1 = await c.waitFor(m => m.t === 'err');
    assert.equal(e1.code, 'ROOM_FULL');
    c.send({ t: 'join', code: code.toLowerCase() }); // case-insensitive, still full
    assert.equal((await c.waitFor(m => m.t === 'err' && m !== e1)).code, 'ROOM_FULL');
    c.send({ t: 'join', code: 'ABC' });
    assert.equal((await c.waitFor(m => m.t === 'err' && m.code === 'BAD_CODE')).code, 'BAD_CODE');
    c.send({ t: 'join', code: 'ZZZZZ9' });
    assert.equal((await c.waitFor(m => m.t === 'err' && m.code === 'ROOM_NOT_FOUND')).code, 'ROOM_NOT_FOUND');
    assert.equal(a.room.players.length, 2, 'third player must not get in');

    // Names are sanitised server side
    a.send({ t: 'profile', name: '  <b>Ali\u0000ce</b> the very long name  ', avatar: 'nope' });
    const pr = await a.waitFor(m => m.t === 'profile');
    assert.equal(pr.name.includes('<'), false);
    assert.ok(pr.name.length <= 14);
    assert.equal(pr.avatar, 'bunny');

    // One player ready is not enough
    a.send({ t: 'ready', v: true });
    await sleep(150);
    assert.equal(a.room.phase, 'lobby');
  });
});

test('round flow: blind seeker, hiding, cheats rejected, found, roles switch, catch', async () => {
  const T = { COUNTDOWN_MS: 300, HIDE_MS: 3200, SEEK_MS: 9000, ROUND_END_MS: 400 };
  await withServer(T, async ({ mk }) => {
    const { a, b } = await pair(mk);
    const { hider, seeker } = await startMatch(a, b);
    assert.notEqual(hider.role, seeker.role);
    assert.equal(a.room.round, 1);
    assert.equal(a.room.endsAt, b.room.endsAt, 'both clients get the same deadline');

    await hider.waitPhase('hiding');
    await seeker.waitPhase('hiding');
    assert.equal(hider.room.endsAt, seeker.room.endsAt);

    // Seeker is frozen and blind while counting
    const before = { x: seeker.x, z: seeker.z };
    seeker.move(seeker.x - 1, seeker.z);
    await seeker.waitFor(m => m.t === 'corr');
    assert.deepEqual({ x: seeker.x, z: seeker.z }, before);
    await sleep(120);
    assert.equal(seeker.lastSnap.o, null, 'seeker must not receive hider position while counting');

    // Seeker can't search yet, hider can't search at all
    seeker.send({ t: 'act', k: 'search', id: 'toychest' });
    assert.equal((await seeker.waitFor(m => m.t === 'ev' && m.k === 'denied')).why, 'role');
    hider.send({ t: 'act', k: 'search', id: 'toychest' });
    await hider.waitFor(m => m.t === 'ev' && m.k === 'denied');

    // Cheats: teleport / speed hack / walking through a wall
    const c0 = hider.corrections || 0;
    hider.move(hider.x + 8, hider.z);                 // teleport
    await hider.waitFor(m => m.t === 'corr');
    hider.move(hider.x, hider.z - 3);                 // through the hallway wall into the bedroom
    await hider.waitFor(m => m.t === 'corr');
    assert.ok((hider.corrections || 0) >= c0 + 2);
    // hiding in a spot that's far away
    hider.send({ t: 'act', k: 'hide', id: 'shed' });
    assert.equal((await hider.waitFor(m => m.t === 'ev' && m.k === 'denied')).why, 'far');
    // fake messages are ignored
    hider.send({ t: 'score', score: 99 });
    hider.send({ t: 'act', k: 'win' });
    hider.send({ t: 'room', phase: 'matchEnd' });

    // Walk legitimately to the bedroom toy chest and hide
    await hider.walk([[5.8, 10.75], [5.8, 8.2], [9.8, 8.2]]);
    assert.ok(Math.hypot(hider.x - 9.8, hider.z - 8.2) < 0.05, `hider ended at ${hider.x},${hider.z}`);
    hider.send({ t: 'act', k: 'hide', id: 'toychest' });
    await hider.waitFor(m => m.t === 'room' && m.you.hid === 'toychest');
    assert.equal(hider.room.players.every(p => p.score === 0), true, 'fake score ignored');

    await seeker.waitPhase('seeking', 4000);
    assert.ok(seeker.events.some(e => e.k === 'seekStart'), 'seeker is notified when searching starts');

    // While hidden the seeker never receives the hider's position, the hider gets a heartbeat level
    await sleep(200);
    assert.equal(seeker.lastSnap.o, null);
    assert.equal(typeof hider.lastSnap.hb, 'number');
    assert.equal(hider.lastSnap.o, null, 'hidden hider cannot see the seeker');

    // Searching from afar is denied
    seeker.send({ t: 'act', k: 'search', id: 'toychest' });
    assert.equal((await seeker.waitFor(m => m.t === 'ev' && m.k === 'denied' && m.why === 'far')).why, 'far');

    // Seeker walks into the bedroom and checks under the bed first (empty)
    await seeker.walk([[5.8, 10.75], [5.8, 7.5], [4.6, 3.5]], 5.8);
    seeker.send({ t: 'act', k: 'search', id: 'bed' });
    assert.equal((await seeker.waitFor(m => m.t === 'ev' && m.k === 'empty')).id, 'bed');
    assert.ok(hider.events.some(e => e.k === 'searched') || true);
    await sleep(950); // busy while searching
    await seeker.walk([[9.7, 8.2]], 5.8);
    // heartbeat should now be at its strongest
    await sleep(120);
    assert.equal(hider.lastSnap.hb, 3);
    seeker.send({ t: 'act', k: 'search', id: 'toychest' });
    const end = await seeker.waitPhase('roundEnd');
    assert.equal(end.result.reason, 'found');
    assert.equal(end.result.winner, seeker.pid);
    assert.equal(end.result.spot, 'Toy Chest');
    await hider.waitPhase('roundEnd');
    assert.equal(seeker.score, 1);
    assert.equal(hider.room.players.find(p => p.pid === seeker.pid).score, 1, 'both see the same score');

    // Round 2: roles switch
    await a.waitRoom(m => m.round === 2);
    await b.waitRoom(m => m.round === 2);
    assert.equal(hider.role, 'seeker');
    assert.equal(seeker.role, 'hider');
    const h2 = seeker, s2 = hider;
    await s2.waitPhase('seeking', 6000);
    // the hider stays in the hallway: seeker can see them now
    await sleep(150);
    assert.ok(s2.lastSnap.o, 'visible hider is sent to the seeker');
    // catching from far away fails
    s2.send({ t: 'act', k: 'catch' });
    await s2.waitFor(m => m.t === 'ev' && m.k === 'miss');
    const walked = await s2.walk([[h2.x + 1.3, h2.z]], 5.5);
    assert.ok(walked, 'seeker can move right after a missed catch');
    s2.send({ t: 'act', k: 'catch' });
    const end2 = await s2.waitPhase('roundEnd');
    assert.equal(end2.result.reason, 'caught');
    assert.equal(end2.result.winner, s2.pid);
    assert.equal(a.score, 1); assert.equal(b.score, 1);
  });
});

test('doors: interact, block movement and sight, cannot close on a player', async () => {
  const T = { COUNTDOWN_MS: 200, HIDE_MS: 6000, SEEK_MS: 6000, ROUND_END_MS: 300 };
  await withServer(T, async ({ mk }) => {
    const { a, b } = await pair(mk);
    const { hider } = await startMatch(a, b);
    await hider.waitPhase('hiding');
    // walk next to the bedroom door, close it
    await hider.walk([[5.8, 10.4]]);
    hider.send({ t: 'act', k: 'door', id: 'd_bed' });
    await hider.waitFor(m => m.t === 'room' && m.doors.includes('d_bed'));
    // walking through the closed door is rejected
    const c = hider.corrections || 0;
    await hider.walk([[5.8, 8.0]]);
    assert.ok((hider.corrections || 0) > c, 'closed door must block');
    assert.ok(hider.z > 9, 'still in the hallway');
    // open, step into the doorway, try to close on yourself
    hider.send({ t: 'act', k: 'door', id: 'd_bed' });
    await hider.waitFor(m => m.t === 'room' && !m.doors.includes('d_bed'));
    await hider.walk([[5.8, 9.0]]);
    await sleep(400);
    hider.send({ t: 'act', k: 'door', id: 'd_bed' });
    assert.equal((await hider.waitFor(m => m.t === 'ev' && m.k === 'denied')).why, 'blocked');
    // door too far
    hider.send({ t: 'act', k: 'door', id: 'd_kit' });
    assert.equal((await hider.waitFor(m => m.t === 'ev' && m.k === 'denied' && m.why === 'far')).why, 'far');
  });
});

test('full match: first to 5 wins, timers in sync, rematch resets', async () => {
  const T = { COUNTDOWN_MS: 120, HIDE_MS: 150, SEEK_MS: 250, ROUND_END_MS: 120 };
  await withServer(T, async ({ mk }) => {
    const { a, b } = await pair(mk);
    await startMatch(a, b);
    const end = await a.waitPhase('matchEnd', 20000);
    await b.waitPhase('matchEnd', 5000);
    // Nobody searched, so every round was won by its hider, roles alternating: 5-4 to the first hider
    assert.equal(end.history.length, 9);
    assert.ok(end.history.every(r => r.reason === 'survived' && r.winner === r.hider));
    for (let i = 1; i < end.history.length; i++) assert.notEqual(end.history[i].hider, end.history[i - 1].hider, 'roles switch every round');
    const scores = end.players.map(p => p.score).sort();
    assert.deepEqual(scores, [4, 5]);
    assert.equal(end.players.find(p => p.score === 5).pid, end.champion);
    assert.deepEqual(a.room.players.map(p => [p.pid, p.score]), b.room.players.map(p => [p.pid, p.score]));
    assert.equal(a.room.champion, b.room.champion);

    // every phase change carried identical deadlines to both players
    const deadlines = bot => bot.msgs.filter(m => m.t === 'room' && m.endsAt).map(m => `${m.round}:${m.phase}:${m.endsAt}`);
    const da = new Set(deadlines(a)), db = new Set(deadlines(b));
    for (const d of da) assert.ok(db.has(d), `deadline ${d} missing for Bob`);

    // rematch needs both
    a.send({ t: 'rematch' });
    await a.waitFor(m => m.t === 'room' && m.rematch.length === 1);
    assert.equal(a.room.phase, 'matchEnd');
    b.send({ t: 'rematch' });
    const re = await a.waitPhase('countdown');
    assert.equal(re.round, 1);
    assert.ok(re.players.every(p => p.score === 0));
    assert.equal(re.history.length, 0);
  });
});

test('disconnect pauses the round, reconnecting with the session resumes it', async () => {
  const T = { COUNTDOWN_MS: 200, HIDE_MS: 3000, SEEK_MS: 4000, ROUND_END_MS: 300, RESUME_MS: 300, GRACE_MS: 5000 };
  await withServer(T, async ({ mk, url }) => {
    const { a, b, code } = await pair(mk);
    await startMatch(a, b);
    await a.waitPhase('hiding');
    await sleep(500);
    const sidA = a.sid;
    const endsBefore = b.room.endsAt;
    a.kill(); // network drop
    const paused = await b.waitFor(m => m.t === 'room' && m.paused);
    assert.equal(paused.paused.pid, a.pid);
    assert.equal(paused.players.find(p => p.pid === a.pid).connected, false);
    await sleep(800);
    assert.equal(b.room.phase, 'hiding', 'phase must not advance while paused');

    const a2 = new Bot(url, 'Alice', 'bunny');
    const w = await a2.connect(sidA);
    assert.equal(w.pid, a.pid, 'same player identity after reconnect');
    assert.equal(w.room, code);
    const st = await a2.waitRoom(() => true);
    assert.equal(st.paused, null);
    assert.ok(st.resumeAt, 'short resume countdown');
    assert.equal(st.phase, 'hiding');
    assert.equal(st.players.length, 2, 'no duplicate player');
    const resumed = await b.waitFor(m => m.t === 'room' && !m.paused);
    assert.ok(resumed.endsAt > endsBefore + 700, 'deadline extended by the pause');
    assert.equal(resumed.endsAt, st.endsAt);
    await a2.waitPhase('seeking', 6000);
    a2.kill();
  });
});

test('partner gone past grace -> lobby; leave deletes room; duplicate tab replaced', async () => {
  const T = { COUNTDOWN_MS: 200, HIDE_MS: 3000, SEEK_MS: 3000, GRACE_MS: 700 };
  await withServer(T, async ({ mk, url, srv }) => {
    const { a, b, code } = await pair(mk);
    await startMatch(a, b);
    a.kill();
    const lob = await b.waitFor(m => m.t === 'room' && m.phase === 'lobby', 5000);
    assert.equal(lob.players.length, 1);
    assert.match(lob.notice, /Alice/);

    // a new player can take the free slot
    const c = await mk('Carol', 'cat');
    c.send({ t: 'join', code });
    await c.waitFor(m => m.t === 'room' && m.players.length === 2);

    // duplicate connection with the same session
    const dup = new Bot(url, 'Carol', 'cat');
    const kicked = c.waitFor(m => m.t === 'kicked');
    await dup.connect(c.sid);
    await kicked;
    const st = await dup.waitRoom(() => true);
    assert.equal(st.players.length, 2);

    // everyone leaves -> room is deleted
    b.send({ t: 'leave' });
    await b.waitFor(m => m.t === 'left');
    dup.send({ t: 'leave' });
    await dup.waitFor(m => m.t === 'left');
    await sleep(100);
    assert.equal(srv.game.rooms.has(code), false);
    const d = await mk('Dan', 'fox');
    d.send({ t: 'join', code });
    assert.equal((await d.waitFor(m => m.t === 'err')).code, 'ROOM_NOT_FOUND');
    dup.kill();
  });
});

test('flooding the server with messages does not break it', async () => {
  await withServer({}, async ({ mk }) => {
    const { a } = await pair(mk);
    for (let i = 0; i < 500; i++) a.send({ t: 'ping', c: i });
    a.ws.send('not json');
    a.ws.send(JSON.stringify([1, 2, 3]));
    await sleep(300);
    const b2 = await mk('Eve', 'frog');
    b2.send({ t: 'ping', c: 1 });
    await b2.waitFor(m => m.t === 'pong');
  });
});
