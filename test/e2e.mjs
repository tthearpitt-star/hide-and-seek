// Browser end-to-end test: a desktop player and a phone player (touch) play through the real UI.
// Requires Playwright + Chrome:  node test/e2e.mjs <baseUrl> <shotsDir>
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const BASE = process.argv[2] || 'http://localhost:3100';
const SHOTS = process.argv[3] || './shots';
const MODE = process.argv[4] || 'round';
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(`[${(performance.now() / 1000).toFixed(1)}s]`, ...a);

const browser = await chromium.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
});
const ctxA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const ctxB = await browser.newContext({ ...devices['Pixel 7'], viewport: { width: 412, height: 915 } });
const A = await ctxA.newPage();
const B = await ctxB.newPage();
const errors = [];
for (const [name, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', e => errors.push(`${name} pageerror: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error') errors.push(`${name} console: ${m.text()}`); });
}
const shot = async (p, name) => { await p.screenshot({ path: `${SHOTS}/${name}.png` }); log('shot', name); };
const state = p => p.evaluate(() => {
  const a = window.__hs.app;
  const me = a.room?.players.find(q => q.pid === a.pid);
  return { screen: a.screen, phase: a.room?.phase, round: a.room?.round, role: me?.role, x: a.me.x, z: a.me.z, hidden: a.me.hidden, code: a.room?.code, scores: a.room?.players.map(q => [q.name, q.score]), champion: a.room?.champion, pid: a.pid, otherVisible: a.other.visible, hb: a.other.hb, paused: !!a.room?.paused, target: a.target?.k, rv: a.room?.v };
});
async function waitFor(p, pred, timeout = 15000, label = '') {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const s = await state(p);
    if (pred(s)) return s;
    await sleep(100);
  }
  throw new Error(`timeout waiting for ${label}: ${JSON.stringify(await state(p))}`);
}

// ---- touch helpers (real touch events -> pointer events in the page)
const cdpB = await ctxB.newCDPSession(B);
async function touch(type, x, y) {
  await cdpB.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
}
async function tapEl(p, sel) {
  const box = await p.locator(sel).boundingBox();
  if (p === B) {
    await cdpB.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 2 }] });
    await sleep(60);
    await cdpB.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else await p.click(sel, { force: true });
}

// Steer like a player would: turn the camera toward the waypoint and push forward.
async function walk(p, points, { sprint = false, maxMs = 20000 } = {}) {
  const t0 = Date.now();
  const isB = p === B;
  for (const [tx, tz] of points) {
    const vp = p.viewportSize();
    const jx = 110, jy = vp.height - 120;
    let pushing = false;
    for (let i = 0; i < 400; i++) {
      const d = await p.evaluate(([tx, tz]) => {
        const { app, world } = window.__hs;
        const dx = tx - app.me.x, dz = tz - app.me.z;
        world.cam.yaw = Math.atan2(-dx, -dz);
        return Math.hypot(dx, dz);
      }, [tx, tz]);
      if (d < 0.3 || Date.now() - t0 > maxMs) { if (process.env.DBG) log('walk exit', i, d.toFixed(2), Date.now() - t0); break; }
      if (!pushing) {
        pushing = true;
        if (isB) { await touch('touchStart', jx, jy); await sleep(30); await touch('touchMove', jx, jy - 60); }
        else { await p.keyboard.down('w'); if (sprint) await p.keyboard.down('Shift'); }
      }
      await sleep(40);
    }
    if (isB) await touch('touchEnd'); else { await p.keyboard.up('w'); await p.keyboard.up('Shift'); }
    await sleep(120);
  }
  return state(p);
}

async function profile(p, name, avatarIdx) {
  await p.goto(BASE + (p === B && globalThis.CODE ? `/?room=${globalThis.CODE}` : '/'));
  await p.waitForSelector('#s-welcome.active');
  await shot(p, `${name}-01-welcome`);
  await p.click('#btn-play', { force: true });
  await p.waitForSelector('#s-profile.active');
  await p.fill('#in-name', name);
  await p.locator('.av').nth(avatarIdx).click({ force: true });
  await shot(p, `${name}-02-profile`);
  await p.click('#btn-profile-ok', { force: true });
}

try {
  // ---------------------------------------------------------------- lobby
  await profile(A, 'Alice', 0);
  await A.waitForSelector('#s-menu.active');
  await shot(A, 'Alice-03-menu');
  await A.click('#btn-create', { force: true });
  await A.waitForSelector('#s-lobby.active');
  const code = (await A.textContent('#lobby-code')).trim();
  log('room code', code);
  if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error('bad code ' + code);
  await shot(A, 'Alice-04-lobby-waiting');
  globalThis.CODE = code;
  await profile(B, 'Bob', 1);
  await B.waitForSelector('#s-lobby.active', { timeout: 10000 });
  await A.waitForFunction(() => window.__hs.app.room?.players.length === 2);
  await sleep(400);
  await shot(A, 'Alice-05-lobby-both');
  await shot(B, 'Bob-05-lobby-both');

  // a third player is refused
  const ctxC = await browser.newContext({ viewport: { width: 800, height: 600 } });
  const C = await ctxC.newPage();
  await C.goto(BASE + '/');
  await C.evaluate(() => localStorage.setItem('hs_profile', JSON.stringify({ name: 'Carol', avatar: 'cat' })));
  await C.goto(BASE + `/?room=${code}`);
  await C.click('#btn-play', { force: true });
  await C.waitForSelector('.toast.err', { timeout: 8000 });
  log('third player toast:', await C.textContent('.toast.err'));
  await shot(C, 'Carol-room-full');
  await ctxC.close();

  if (MODE === 'match') {
    // quick server: play whole match by timeouts, check championship + rematch UI
    await A.click('#btn-ready', { force: true }); await tapEl(B, '#btn-ready');
    await waitFor(A, s => s.phase === 'countdown', 8000, 'countdown');
    await waitFor(A, s => s.phase === 'roundEnd', 30000, 'first roundEnd');
    await sleep(300);
    await shot(A, 'match-roundEnd-A'); await shot(B, 'match-roundEnd-B');
    const end = await waitFor(A, s => s.phase === 'matchEnd', 120000, 'matchEnd');
    const endB = await waitFor(B, s => s.phase === 'matchEnd', 5000, 'matchEnd B');
    log('final', JSON.stringify(end.scores), 'B sees', JSON.stringify(endB.scores));
    if (JSON.stringify(end.scores) !== JSON.stringify(endB.scores)) throw new Error('scores differ between players');
    if (!end.scores.some(([, s]) => s === 5)) throw new Error('no one reached 5');
    await sleep(1500);
    await shot(A, 'match-champion-A'); await shot(B, 'match-champion-B');
    await A.click('#btn-rematch', { force: true });
    await B.waitForFunction(() => window.__hs.app.room?.rematch.length === 1);
    await sleep(300);
    await shot(B, 'match-rematch-B'); await shot(A, 'match-rematch-A');
    await tapEl(B, '#btn-rematch');
    const re = await waitFor(A, s => s.phase === 'countdown' && s.round === 1, 8000, 'rematch countdown');
    log('rematch started, scores', JSON.stringify(re.scores));
    await sleep(500);
    await shot(B, 'match-rematch-countdown-B');
  } else {
    // ---------------------------------------------------------------- ready up
    await A.click('#btn-ready', { force: true });
    await sleep(300);
    await shot(B, 'Bob-06-partner-ready');
    await tapEl(B, '#btn-ready');
    await waitFor(A, s => s.phase === 'countdown', 8000, 'countdown');
    await sleep(700);
    await shot(A, 'Alice-07-countdown'); await shot(B, 'Bob-07-countdown');
    const sa = await state(A), sb = await state(B);
    log('roles', sa.role, sb.role);
    if (sa.role === sb.role) throw new Error('roles must differ');
    const hider = sa.role === 'hider' ? A : B, seeker = hider === A ? B : A;
    const hn = hider === A ? 'Alice' : 'Bob', sn = hider === A ? 'Bob' : 'Alice';

    await waitFor(hider, s => s.phase === 'hiding', 8000, 'hiding');
    await sleep(400);
    await shot(seeker, `${sn}-08-seeker-counting`);
    await shot(hider, `${hn}-08-hider-start`);
    // seeker can't move while counting
    const s0 = await state(seeker);
    await walk(seeker, [[s0.x - 3, s0.z]], { maxMs: 1500 }).catch(() => {});
    const s1 = await state(seeker);
    log('seeker moved while counting?', Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(3));
    if (Math.hypot(s1.x - s0.x, s1.z - s0.z) > 0.05) throw new Error('seeker moved during counting');

    // hider walks into the bedroom and hides in the toy chest
    await walk(hider, [[5.8, 10.75], [5.8, 8.2]], { sprint: true });
    await shot(hider, `${hn}-09-hider-bedroom`);
    await walk(hider, [[9.75, 8.2]]);
    let hs = await state(hider);
    for (let k = 0; k < 4 && !(await hider.evaluate(() => !!window.__hs.app.hideTarget)); k++) hs = await walk(hider, [[9.8, 8.2]]);
    log('hider at', hs.x.toFixed(2), hs.z.toFixed(2));
    await sleep(200);
    await shot(hider, `${hn}-10-hide-prompt`);
    if (hider === A) await A.keyboard.press('q'); else await tapEl(B, '#btn-hide');
    hs = await waitFor(hider, s => s.hidden === 'toychest', 4000, 'hidden');
    await sleep(300);
    await shot(hider, `${hn}-11-hidden`);

    // seeking
    await waitFor(seeker, s => s.phase === 'seeking', 25000, 'seeking');
    await sleep(900);
    await shot(seeker, `${sn}-12-seek-start`);
    let ss = await state(seeker);
    if (ss.otherVisible) throw new Error('seeker can see a hidden hider!');
    await walk(seeker, [[5.8, 10.75]], { sprint: true });
    // close and reopen the bedroom door
    await seeker.evaluate(() => {});
    await walk(seeker, [[5.8, 9.8]]);
    ss = await state(seeker);
    log('seeker target near door:', ss.target);
    await walk(seeker, [[5.8, 7.5], [4.6, 3.6]]);
    ss = await state(seeker);
    log('seeker target near bed:', ss.target);
    await shot(seeker, `${sn}-13-search-prompt`);
    if (seeker === A) await A.keyboard.press('e'); else await tapEl(B, '#btn-interact');
    await sleep(500);
    await shot(seeker, `${sn}-14-searching-bed`);
    await shot(hider, `${hn}-14-hider-heartbeat`);
    await sleep(700);
    let w1 = await walk(seeker, [[9.7, 8.2]]);
    for (let k = 0; k < 4 && w1.target !== 'search'; k++) w1 = await walk(seeker, [[9.75 + (k % 2) * 0.1, 8.2]]);
    log('seeker after walk', w1.x.toFixed(2), w1.z.toFixed(2));
    await sleep(600);
    const w2 = await state(seeker);
    log('seeker 600ms later', w2.x.toFixed(2), w2.z.toFixed(2), JSON.stringify(await seeker.evaluate(() => window.__hs.app.stats)));
    const hb = await state(hider);
    log('hider heartbeat level', hb.hb);
    if (seeker === A) await A.keyboard.press('e'); else await tapEl(B, '#btn-interact');
    const r1 = await waitFor(seeker, s => s.phase === 'roundEnd', 5000, 'found');
    await sleep(700);
    await shot(seeker, `${sn}-15-round-result`);
    await shot(hider, `${hn}-15-round-result`);
    const rh = await state(hider);
    log('scores seeker view', JSON.stringify(r1.scores), 'hider view', JSON.stringify(rh.scores));
    if (JSON.stringify(r1.scores) !== JSON.stringify(rh.scores)) throw new Error('scores differ');

    // round 2: roles switch
    const r2a = await waitFor(A, s => s.round === 2 && s.phase === 'countdown', 15000, 'round 2');
    const r2b = await waitFor(B, s => s.round === 2, 5000, 'round 2 B');
    log('round 2 roles', r2a.role, r2b.role);
    if (r2a.role !== sb.role || r2b.role !== sa.role) throw new Error('roles did not switch');
    await sleep(600);
    await shot(A, 'Alice-16-round2-countdown'); await shot(B, 'Bob-16-round2-countdown');

    // refresh the phone mid-round -> should reconnect into the same game
    await waitFor(A, s => s.phase === 'hiding', 8000, 'r2 hiding');
    await sleep(500);
    await B.reload();
    await B.waitForFunction(() => window.__hs?.app.room?.phase === 'hiding' || window.__hs?.app.room?.phase === 'seeking', null, { timeout: 15000 });
    const afterReload = await state(B);
    log('after reload B is in', afterReload.phase, 'round', afterReload.round, 'role', afterReload.role);
    if (afterReload.round !== 2) throw new Error('reload lost the game');
    await sleep(800);
    await shot(B, 'Bob-17-after-reload');

    // network drop: B can't reconnect for a bit -> A sees pause
    await B.evaluate(() => { const n = window.__hs.net; n.stopped = true; n.ws.close(); });
    await waitFor(A, s => s.paused, 6000, 'paused');
    await sleep(400);
    await shot(A, 'Alice-18-partner-disconnected');
    await B.evaluate(() => { const n = window.__hs.net; n.stopped = false; n.retry = 1; n.connectNow(); });
    await waitFor(A, s => !s.paused, 8000, 'resumed');
    await sleep(500);
    await shot(A, 'Alice-19-resumed'); await shot(B, 'Bob-19-resumed');
    const ra = await state(A), rb = await state(B);
    log('after resume', ra.phase, rb.phase, 'rounds', ra.round, rb.round);

    // mobile landscape layout
    await B.setViewportSize({ width: 915, height: 412 });
    await sleep(800);
    await shot(B, 'Bob-20-landscape');

    // round 2 seeking: hider stays in the hallway in plain sight, seeker catches them
    const h2 = afterReload.role === 'hider' ? B : A, s2 = h2 === A ? B : A;
    await waitFor(s2, s => s.phase === 'seeking', 40000, 'r2 seeking');
    await sleep(800);
    const hp = await state(h2);
    const sp = await waitFor(s2, s => s.otherVisible, 4000, 'hider visible to seeker');
    log('seeker sees hider in the open:', sp.otherVisible);
    let cs = await walk(s2, [[hp.x + 1.3, hp.z]], { sprint: true });
    for (let k = 0; k < 4 && cs.target !== 'catch'; k++) cs = await walk(s2, [[hp.x + 1.1, hp.z]]);
    await shot(s2, 'catch-prompt');
    if (s2 === A) await A.keyboard.press('e'); else await tapEl(B, '#btn-interact');
    const caught = await waitFor(s2, s => s.phase === 'roundEnd', 5000, 'caught');
    const res = await s2.evaluate(() => window.__hs.app.room.result.reason);
    log('round 2 result:', res, JSON.stringify(caught.scores));
    await sleep(700);
    await shot(s2, 'caught-result');
    const calls = await A.evaluate(() => { const w = window.__hs.world; w.render(); return w.renderer.info.render.calls; });
    log('draw calls per frame:', calls);
  }

  // timers in sync: compare displayed timer text
  const ta = await A.textContent('#hud-timer').catch(() => '');
  const tb = await B.textContent('#hud-timer').catch(() => '');
  log('timers A/B', ta, tb);
} catch (e) {
  console.error('E2E FAILED:', e.message);
  await shot(A, 'fail-A').catch(() => {}); await shot(B, 'fail-B').catch(() => {});
  process.exitCode = 1;
} finally {
  const fps = await A.evaluate(() => 1 / (window.__hs.world.frameTimes.reduce((a, b) => a + b, 0) / Math.max(1, window.__hs.world.frameTimes.length))).catch(() => 0);
  log('approx fps (software GL)', fps.toFixed(1));
  console.log('ERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
  await browser.close();
}
