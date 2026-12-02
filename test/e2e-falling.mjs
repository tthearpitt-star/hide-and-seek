// Two phone-sized browsers play The Art of Falling start to finish through the real UI.
// node test/e2e-falling.mjs <baseUrl> <shotsDir>   (needs playwright)
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const BASE = process.argv[2] || 'http://localhost:3000';
const SHOTS = process.argv[3] || './shots-falling';
fs.mkdirSync(SHOTS, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const A = await (await browser.newContext({ ...devices['Pixel 7'] })).newPage();
const B = await (await browser.newContext({ ...devices['iPhone 13'] })).newPage();
const errors = [];
for (const [n, p] of [['A', A], ['B', B]]) {
  p.on('pageerror', e => errors.push(`${n}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)|ERR_|Failed to load resource/.test(m.text())) errors.push(`${n} console: ${m.text()}`); });
}
const shot = (p, name) => p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false }).then(() => log('shot', name));
const st = p => p.evaluate(() => window.__aof.app.st);
const click = (p, sel) => p.click(sel, { force: true, timeout: 5000 });
const shotOnce = new Set();
async function maybeShot(p, key, name) { if (!shotOnce.has(key)) { shotOnce.add(key); await sleep(700); await shot(p, name); } }

try {
  // ---- Player A: create
  await A.goto(`${BASE}/falling/`);
  await sleep(600);
  await shot(A, '01-welcome');
  await click(A, '#btn-begin');
  await A.fill('#in-name', 'Ari');
  await click(A, '.int[data-k="midnight"]');
  await shot(A, '02-profile');
  await click(A, '#btn-profile');
  await A.waitForSelector('#s-menu.active');
  await shot(A, '03-menu');
  await click(A, '#btn-create');
  await A.waitForSelector('#s-lobby.active');
  const id = (await A.textContent('#lobby-id')).trim();
  log('game id', id);
  await shot(A, '04-lobby-waiting');

  // ---- Player B: join from the invite link
  await B.goto(`${BASE}/falling/?game=${id}`);
  await click(B, '#btn-begin');
  await B.fill('#in-name', 'Mira');
  await click(B, '.int[data-k="flirty"]');
  await click(B, '#btn-profile');
  await B.waitForSelector('#s-lobby.active', { timeout: 10000 });
  await A.waitForFunction(() => window.__aof.app.st?.players[2]);
  await sleep(500);
  await shot(B, '05-lobby-both');
  await click(A, '#btn-ready'); await click(B, '#btn-ready');
  await A.waitForFunction(() => window.__aof.app.st?.phase === 'intro');
  await sleep(1800);
  await shot(A, '06-chapter1-intro');
  await shot(B, '06b-chapter1-intro-B');

  // ---- play every scene through the UI
  let k = 0;
  const acted = { A: '', B: '' };
  async function act(p, who) {
    const s = await st(p);
    if (!s) return false;
    if (s.phase === 'ending') return true;
    const key = `${s.phase}|${s.dash?.chapter}|${s.scene?.id}|${s.answered}|${s.ready?.me}|${s.v}`;
    if (key === acted[who]) return false;
    if (['intro', 'reveal', 'chapterEnd'].includes(s.phase)) {
      if (s.ready.me) return false;
      if (s.phase === 'reveal') await maybeShot(p, `rev-${s.reveal.type}-${who}`, `reveal-${s.reveal.type}-${who}`);
      if (s.phase === 'chapterEnd' && [1, 2, 7].includes(s.dash.chapter)) await maybeShot(p, `ce${s.dash.chapter}${who}`, `chapter${s.dash.chapter}-end-${who}`);
      if (s.phase === 'intro' && s.chapter.midnight) await maybeShot(p, `mid${who}`, `midnight-intro-${who}`);
      if (s.phase === 'reveal' && s.reveal.type === 'write' && who === 'B') { await click(p, '#renv'); await sleep(800); await maybeShot(p, 'letter-open', 'reveal-letter-opened-B'); }
      await click(p, '#btn-next');
      acted[who] = key;
      return false;
    }
    if (s.phase !== 'scene') return false;
    if (s.answered) { if (who === 'A') await maybeShot(p, 'sealed', 'sealed-waiting-A'); acted[who] = key; return false; }
    const sc = s.scene;
    await maybeShot(p, `sc-${sc.type}-${who}`, `scene-${sc.type}-${who}`);
    const n = k++;
    switch (sc.type) {
      case 'choice': {
        const opts = await p.$$('#opts .choice');
        if (n % 9 === 4 && sc.custom) { await opts[opts.length - 1].click({ force: true }); await p.fill('#custom', 'Only if you stay up with me.'); }
        else await opts[n % (opts.length - (sc.custom ? 1 : 0))].click({ force: true });
        await click(p, '#btn-seal'); break;
      }
      case 'guess': {
        const g1 = await p.$$('[data-group="mine"] .choice'), g2 = await p.$$('[data-group="guess"] .choice');
        await g1[n % g1.length].click({ force: true }); await g2[(n + 1) % g2.length].click({ force: true });
        await click(p, '#btn-seal'); break;
      }
      case 'write': await p.fill('#write', `${who === 'A' ? 'Ari' : 'Mira'} wrote this for ${sc.title}. You make midnight feel shorter.`); await click(p, '#btn-seal'); break;
      case 'pick': { const t = await p.$$('.tile'); await t[sc.kind === 'date' ? 0 : n % t.length].click({ force: true }); await click(p, '#btn-seal'); break; }
      case 'task':
        if (sc.locked) { await click(p, '#btn-locked'); break; }
        await click(p, '#env'); await sleep(700);
        await maybeShot(p, `env-open-${who}`, `envelope-open-${who}`);
        await click(p, '#btn-done'); break;
      case 'lock': await p.fill('#lockword', 'home'); await click(p, '#btn-seal'); break;
      case 'judge': { const c = await p.$$('.choice'); await c[0].click({ force: true }); break; }
    }
    acted[who] = key;
    return false;
  }

  let letterSent = false, reloaded = false, sheets = false;
  for (let i = 0; i < 3000; i++) {
    const [ea, eb] = await Promise.all([act(A, 'A'), act(B, 'B')]);
    if (ea && eb) break;
    const s = await st(A);
    if (!letterSent && s?.dash?.chapter === 2 && s.phase === 'scene') {
      letterSent = true;
      await click(B, '#btn-inbox'); await click(B, '[data-tab="new"]');
      await B.fill('#lt-text', 'Meet me at Platform 0. Come alone. Bring snacks.');
      await click(B, '#lt-send'); await sleep(400); await click(B, '#sheet-close');
      await A.waitForSelector('.toast.gold', { timeout: 5000 });
      await shot(A, 'letter-notification-A');
      await click(A, '#btn-inbox'); await sleep(500); await shot(A, 'inbox-A'); await click(A, '#sheet-close');
    }
    if (!reloaded && s?.dash?.chapter === 4 && s.phase === 'scene') {
      reloaded = true;
      log('reloading phone B mid-chapter');
      await B.reload();
      await B.waitForFunction(() => window.__aof?.app.st?.dash?.chapter === 4, null, { timeout: 15000 });
      log('B is back in chapter 4');
      acted.B = '';
    }
    if (!sheets && s?.dash?.chapter === 6 && s.phase === 'intro') {
      sheets = true;
      await click(A, '#btn-dash'); await sleep(500); await shot(A, 'dashboard-A'); await click(A, '#sheet-close');
      await click(B, '#btn-treasure'); await sleep(500); await shot(B, 'treasures-B'); await click(B, '#sheet-close');
    }
    await sleep(120);
  }
  const ea = await st(A), eb = await st(B);
  if (ea.phase !== 'ending' || eb.phase !== 'ending') throw new Error(`did not reach the ending: ${ea.phase} ${eb.phase}`);
  if (ea.ending.key !== eb.ending.key) throw new Error('different endings!');
  log('ENDING:', ea.ending.title, '| rewards:', ea.rewards.map(r => r.id).join(', '));
  await sleep(1200);
  await shot(A, 'ending-A');
  await A.evaluate(() => window.scrollTo(0, 900)); await sleep(300); await shot(A, 'ending-A-letter');
  await shot(B, 'ending-B');
} catch (e) {
  console.error('E2E FAILED:', e.message);
  await shot(A, 'fail-A').catch(() => {}); await shot(B, 'fail-B').catch(() => {});
  process.exitCode = 1;
} finally {
  console.log('ERRORS:', errors.length ? `\n${errors.join('\n')}` : 'none');
  await browser.close();
}
