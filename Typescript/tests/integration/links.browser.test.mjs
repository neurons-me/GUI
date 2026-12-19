// The conditions of the link model (src/react/link.ts, tests/link.test.ts), checked against the REAL components.
//
// What runs: the real <Cleaker> (as netget mounts it) in a real browser (Playwright/Chromium), served by the demo dev
// server (demo/links.html). What is controlled: the transports. Each link's origin is a fake monad (fakeMonads.mjs)
// reached through the browser's network layer, so the components fetch exactly as they ship and every request is
// counted per transport; a reply can be held (a late answer) and a transport can be made to fail.
//
//   node tests/integration/links.browser.test.mjs          (from Typescript/)
//
// Not part of `test:runtime` while any of this fails (that is the prebuild); it joins it when it passes.
// Each condition prints PASS/FAIL with what was observed, so a failure names where state is shared or replaced.
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { fakeMonad, routeMonads } from './fakeMonads.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on('error', reject);
});

async function startHarness() {
  const port = await freePort();
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: root, env: { ...process.env, DEMO: 'true', BROWSER: 'none' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stop = () => { try { child.kill('SIGTERM'); } catch { /* already gone */ } };
  process.on('exit', stop);
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i += 1) {
    try { const r = await fetch(`${origin}/links.html`); if (r.ok) return { origin, stop, pid: child.pid }; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  stop();
  throw new Error('harness server did not come up');
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};

/** Wait for a condition in the page; true/false, never throws. */
const until = async (page, fn, arg, timeout = 3000) => {
  try { await page.waitForFunction(fn, arg, { timeout }); return true; } catch { return false; }
};

const bodyText = (page) => page.evaluate(() => document.body.innerText);
// Signed in on the namespace's own page the shell unfolds (GRO-33): Sign out is in the docked QR's menu, and the session
// is said on the page by its own mark on that QR (bars.left.session). Either one means a session is open here.
const SESSION_SHOWN = '[data-cleaker-signout], button[aria-label="Sign out"], [data-gui-node-id="GUI.window.layout.bars.left.session"]';
const hasSignOut = (page) => page.evaluate((sel) => !!document.querySelector(sel), SESSION_SHOWN);
const signedInAs = (page) => until(page, (sel) => !!document.querySelector(sel), SESSION_SHOWN, 2500);

async function open(browser, harness, monads, { ns = 'a.test', transport = 'http://a.test', viewport } = {}) {
  const context = await browser.newContext(viewport ? { viewport } : undefined);
  await routeMonads(context, monads);
  const page = await context.newPage();
  page.on('pageerror', () => { /* an operation a link refuses is reported by the check that did it */ });
  await page.goto(`${harness.origin}/links.html?ns=${ns}&transport=${encodeURIComponent(transport)}`);
  await openSignIn(page);
  await until(page, () => !!document.querySelector('input[type=password]'), null, 6000);
  return { context, page };
}

// The bare signed-out landing starts as one door: the QR.me alone. Pushing the QR shows only Username
// (stage 1); a typed Username confirmed with Enter unfolds Secret, the .me submit and Register / Recover (stage 2).
// Open the door all the way to stage 2, so the form can be driven as before.
async function openSignIn(page) {
  const ready = () => !!document.querySelector('input[type=password]') || !!document.querySelector('[data-cleaker-signout], button[aria-label="Sign out"]');
  await until(page, () => !!document.querySelector('input[type=password]') || !!document.querySelector('[data-cleaker-signout], button[aria-label="Sign out"]') || !!document.querySelector('[data-gui-node-id$=".qr"]'), null, 8000);
  if (await page.evaluate(ready)) return;
  const door = page.locator('[data-gui-node-id$=".qr"]');
  // A push before the namespace has answered is not the door yet: push again until Username shows.
  for (let i = 0; i < 6 && !(await page.locator('input[aria-label="Username"]').count()) && (await door.count()); i += 1) {
    await door.first().click().catch(() => {});
    await until(page, () => !!document.querySelector('input[aria-label="Username"]') || !!document.querySelector('input[type=password]'), null, 1200);
  }
  await until(page, () => !!document.querySelector('input[aria-label="Username"]') || !!document.querySelector('input[type=password]') || !!document.querySelector('[data-cleaker-signout], button[aria-label="Sign out"]'), null, 3000);
  if (await page.evaluate(ready)) return;
  const user = page.locator('input[aria-label="Username"]');
  if (await user.count()) {
    const temporary = !(await user.inputValue()).trim();
    if (temporary) await user.fill('user');
    await user.press('Enter');
    await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
    // Leave Username as it was before opening (empty), so the card's label is the one the checks expect.
    if (temporary) await user.fill('');
    return;
  }
  await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
}

const fillCredentials = async (page, username, secret) => {
  await page.fill('input[aria-label="Username"]', username);
  await page.fill('input[type=password]', secret);
};
const canSubmit = (page) => page.locator('button:has-text(".me"):not([disabled])').count().then((n) => n > 0);

async function signIn(page, username, secret) {
  await fillCredentials(page, username, secret);
  await page.click('button:has-text(".me"):not([disabled])', { timeout: 3000 });
}

/** The QR's address editor: the pencil opens it on top of the QR, with the whole `me://` address in it. */
const EDIT_INPUT = '[data-gui-node-id$=".namespace.edit.input"]';
async function openAddressEditor(page) {
  const edit = page.locator('button[aria-label="Edit namespace"]');
  // Signed in on the namespace's own page there is no QR card on the page: the pencil is on the docked QR's menu.
  if (!(await edit.count())) {
    const docked = page.locator('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
    if (await docked.count()) {
      // GRO-43: signed in the tree already opens as railview; the QR is pressed only when it is folded
      const isOpen = () => page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open');
      if (!(await isOpen())) await docked.first().click().catch(() => {});
      // GRO-35: the docked QR deploys its capsule; the pencil is on the full card its .me opens.
      if (await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 1500)) {
        await page.locator('[data-qr-capsule-item="card"]').click().catch(() => {});
      }
      await until(page, () => !!document.querySelector('button[aria-label="Edit namespace"]'), null, 2000);
    }
  }
  if (!(await edit.count())) return null;
  await edit.first().click();
  const input = page.locator(EDIT_INPUT);
  if (!(await input.count())) return null;
  return input;
}

/** The one control the card has for choosing which namespace it is about: its label and the pencil. */
async function selectLink(page, namespace) {
  const input = await openAddressEditor(page);
  if (!input) return false;
  await input.fill(namespace);
  await input.press('Enter');
  return true;
}

const cardTarget = (page) => page.evaluate((sel) => {
  const input = document.querySelector(sel);
  if (input) return input.value;
  const text = [...document.querySelectorAll('svg text')].map((t) => t.textContent || '').find((t) => /\S/.test(t));
  return (text || '').replace(/\s+/g, ' ').trim();
}, EDIT_INPUT);

async function main() {
  const harness = await startHarness();
  const browser = await chromium.launch();
  console.log(`harness ${harness.origin} (pid ${harness.pid})\n`);
  try {
    // ── 1. A has a session; selecting B does not lend it, change it or close it ─────────────────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      await signIn(page, 'ana', 'secret-a');
      const inA = await signedInAs(page);
      check('1.0 A is signed in (setup)', inA && a.opened.includes('ana.a.test'), `opened at A: ${a.opened.join(',') || '-'}`);
      const aOpensBefore = a.count(/POST \/claims\/signIn/);

      const selected = await selectLink(page, 'b.test');
      check('1.1 while A is signed in, the card can select another link', selected, selected ? '' : 'no control to choose another namespace once a session is open (QRConnect: editableRoot={!authenticated})');
      const notReached = 'not reached: B cannot be selected while A holds the only session';
      // B answers through its own channel; the card offers its form once it has
      if (selected) await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      const text = selected ? await bodyText(page) : '';
      check('1.2 the card is now about B', selected && /b\.test/.test(await cardTarget(page)), selected ? `target: ${await cardTarget(page)}` : notReached);
      check('1.3 B does not borrow A\'s session', selected && !(await hasSignOut(page)) && (await page.locator('input[type=password]').count()) > 0,
        selected ? ( (await hasSignOut(page)) ? 'B\'s card shows A\'s session (Sign out)' : `form offered: ${(await page.locator('input[type=password]').count()) > 0}`) : notReached);
      check('1.4 selecting B asked A for nothing', selected && a.count(/POST \/claims\/signIn/) === aOpensBefore, selected ? '' : notReached);
      const back = selected && await selectLink(page, 'a.test');
      check('1.5 selecting A again finds its session still open, unchanged', back && (await signedInAs(page)) && a.count(/POST \/claims\/signIn/) === aOpensBefore,
        back ? `A sign-ins: ${a.count(/POST \/claims\/signIn/)} (was ${aOpensBefore})` : notReached);
      await context.close();
    }

    // ── 2. An operation from the card reaches only the selected link, and replaces nothing ─────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      await signIn(page, 'ana', 'secret-a');
      const inA = await signedInAs(page);
      check('2.0 A is signed in (setup)', inA);
      const selected = await selectLink(page, 'b.test');
      check('2.1 B is selected from the card while A holds a session', selected, selected ? '' : 'no control to choose another namespace once a session is open');
      let aSignIns = 0; let bSignIns = 0; let operated = false;
      if (selected) {
        await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
        const aBefore = a.count(/POST \/claims\/signIn/);
        b.reset();
        try { await signIn(page, 'bob', 'secret-b'); operated = true; } catch (e) { /* reported below */ }
        await page.waitForTimeout(1200);
        aSignIns = a.count(/POST \/claims\/signIn/) - aBefore;
        bSignIns = b.count(/POST \/claims\/signIn/);
      }
      check('2.2 the operation went to B\'s transport', operated && bSignIns > 0, `B sign-ins: ${bSignIns}`);
      check('2.3 A\'s transport got nothing from it', operated && aSignIns === 0, `A sign-ins since: ${aSignIns}`);
      check('2.4 what B opened is B\'s name', operated && b.opened.length > 0 && b.opened.every((n) => /\.b\.test$/.test(n)), `B opened: ${b.opened.join(',') || '-'}`);
      const back = selected && await selectLink(page, 'a.test');
      check('2.5 A\'s session was not replaced by the one made for B', back && (await signedInAs(page)) && /ana\.a\.test/.test(await bodyText(page)) && !/bob\.b\.test/.test(await bodyText(page).catch(() => '')),
        back ? '' : 'not reached');
      await context.close();
    }

    // ── 3. A late answer from the previous destination does not confirm the new one ────────────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const releaseA = a.gate('surface');                  // A's answers are held...
      const releaseB = b.gate('channel');                  // ...and so is B's: nothing has answered for B yet
      const context = await browser.newContext();
      await routeMonads(context, [a, b]);
      const page = await context.newPage();
      page.on('pageerror', () => {});
      await page.goto(`${harness.origin}/links.html?ns=a.test&transport=${encodeURIComponent('http://a.test')}`);
      await openSignIn(page);
      await until(page, () => !!document.querySelector('button[aria-label="Edit namespace"]'), null, 4000);
      const selected = await selectLink(page, 'b.test');
      check('3.0 B selected while neither A nor B has answered (setup)', selected);
      const offered = async () => (await page.locator('input[type=password]').count()) > 0;
      await page.waitForTimeout(800);
      check('3.1 nothing has answered for B: the card offers no operation on it', !(await offered()) || !(await canSubmit(page)), `form offered: ${await offered()}`);
      releaseA();                                          // A answers now, late
      await page.waitForTimeout(1000);
      check('3.2 A\'s late answer does not make B actionable', !(await offered()) || !(await canSubmit(page)), `form offered after A answered: ${await offered()}`);
      releaseB();                                          // B's own answer
      await openSignIn(page);                          // the bare landing shows `.me` only once the namespace answered: open its options then
      const shown = await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      if (shown) await fillCredentials(page, 'bob', 'secret-b');
      check('3.3 B\'s own answer is what makes it actionable', shown && (await canSubmit(page)), `form offered after B answered: ${shown}`);
      await context.close();
    }

    // ── 4. A reply that arrives after the selection moved lands on the link it was asked for ───────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      const releaseSignIn = a.gate('open');                // A's sign-in is held in flight
      await fillCredentials(page, 'ana', 'secret-a');
      await page.click('button:has-text(".me"):not([disabled])', { timeout: 3000 });
      const selected = await selectLink(page, 'b.test');   // the person moves on to B meanwhile
      check('4.0 B selected while A\'s sign-in is still in flight (setup)', selected);
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      releaseSignIn();                                     // A's reply arrives now, late
      await page.waitForTimeout(1500);
      const text = await bodyText(page);
      check('4.1 the late reply does not make B look signed in', !(await hasSignOut(page)) && !/ana\.a\.test/.test(await cardTarget(page)),
        (await hasSignOut(page)) ? 'B\'s card shows A\'s late session' : '');
      const back = await selectLink(page, 'a.test');
      check('4.2 it did land on A', back && (await signedInAs(page)) && /ana\.a\.test/.test(await bodyText(page)), back ? '' : 'could not select A');
      await context.close();
    }

    // ── 5. The surface and the semantic path are independent ───────────────────────────────────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a]);
      await page.evaluate(() => window.__harness.setSemanticPath('/netget'));
      // The path reaches the link on the next render: wait for it to be shown, not for a fixed delay.
      await until(page, () => [...document.querySelectorAll('svg text')].some((t) => /a\.test\/netget/.test(t.textContent || '')) || /a\.test\/netget/.test(document.body.innerText), null, 4000);
      const labelBefore = await cardTarget(page);
      const pathBefore = await page.evaluate(() => window.location.pathname);
      check('5.0 the semantic path is shown with the link (setup)', /a\.test\/netget/.test(labelBefore), labelBefore);

      // navigate the surface: a route of the page
      await page.evaluate(() => { window.history.pushState({}, '', '/users'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await until(page, () => true, null, 500);
      const labelAfterNav = await page.evaluate(() => [...document.querySelectorAll('svg text, a, span')].map((e) => e.textContent || '').find((t) => /a\.test/.test(t)) || '');
      check('5.1 navigating the surface keeps the link and the semantic path', /a\.test\/netget/.test(labelAfterNav) || /a\.test\/netget/.test(await bodyText(page)),
        `after /users: ${labelAfterNav.replace(/\s+/g, ' ').slice(0, 60)}`);

      // change the semantic path: the surface does not move
      await page.evaluate(() => window.__harness.setSemanticPath('/ideas'));
      await until(page, () => true, null, 500);
      const pathAfter = await page.evaluate(() => window.location.pathname);
      check('5.2 changing the semantic path leaves the surface where it was', pathAfter === '/users', `pathname: ${pathAfter} (was ${pathBefore} before navigating)`);
      check('5.3 ...and the semantic path is the new one', /a\.test\/ideas/.test(await bodyText(page)), '');

      // the search sits in the top bar, so the /users page reserves no band under the bar for it (it used to: 72px of padding on top)
      // (the namespace's own landing, signed out, has no bars; they mount when the surface leaves it, so let the layout settle)
      const measureUsersGap = () => page.evaluate(() => {
        const bar = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]');
        const title = document.querySelector('[data-gui-node-id="GUI.window.layout.content.users"] h6');
        if (!bar || !title) return null;
        return Math.round(title.getBoundingClientRect().top - bar.getBoundingClientRect().bottom);
      });
      let usersGap = await measureUsersGap();
      for (let i = 0; i < 20 && (usersGap === null || usersGap < 0); i += 1) { await page.waitForTimeout(100); usersGap = await measureUsersGap(); }
      check('5.4 /users: the title starts right under the top bar (no band reserved for the search)', usersGap !== null && usersGap >= 0 && usersGap <= 28,`gap: ${usersGap}px (measured 87px with the reserved band: 72 + the table's 16, less the line's own offset)`);
      await context.close();
    }
    // ── 6. The corner: a stable, whole-cell control that names the selected link and keeps the facts apart ──────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      // The corner is the app's brand: the position QR, a link to the identity page that carries the three facts in its title.
      // The bar's expand arrow is a separate control (6.9), so it is not the corner and carries none of these facts.
      const BRAND = '[data-gui-node-id="GUI.window.layout.bars.left.identity"]';
      const corner = () => page.evaluate((brandSelector) => {
        const btn = document.querySelector(brandSelector);
        if (!btn) return null;
        const r = btn.getBoundingClientRect();
        const qr = btn.querySelector('[data-gui-node-id="GUI.window.layout.bars.top.position"]');
        return { x: r.x, y: r.y, w: r.width, h: r.height, title: btn.getAttribute('title') || '', face: qr ? qr.getAttribute('aria-label') : null };
      }, BRAND);
      // The signed-out landing is bare (just the QR.me card and Settings), so the corner, which lives in the bars, is read on
      // another route of the same page (/users) and the card on the landing; both follow the same selected link.
      const goTo = async (to) => {
        await page.evaluate((path) => { window.history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate')); }, to);
        await page.waitForTimeout(400);
      };
      const atBars = async (fn) => { const back = new URL(page.url()).pathname + new URL(page.url()).search; await goTo('/users'); try { return await fn(); } finally { await goTo(back); } };
      const qrValues = async () => {
        const read = () => page.evaluate(() => {
          const all = [...document.querySelectorAll('[data-qr-value]')];
          const badge = all.find((e) => e.getAttribute('data-gui-node-id') === 'GUI.window.layout.bars.top.position');
          const card = all.find((e) => e !== badge);
          return { badge: badge ? badge.getAttribute('data-qr-value') : null, card: card ? card.getAttribute('data-qr-value') : null };
        });
        const card = (await read()).card;
        const badge = (await atBars(read)).badge;
        return { badge, card };
      };
      const c0 = await atBars(corner);
      check('6.1 the brand is the whole corner cell, flush with the window', !!c0 && c0.x === 0 && c0.y === 0 && c0.w >= 56 && c0.h >= 48, c0 ? `x=${c0.x} y=${c0.y} ${c0.w}x${c0.h}` : 'no control');
      const c1 = await atBars(async () => { await page.hover(BRAND); await page.waitForTimeout(250); return corner(); });
      check('6.2 pointing at it does not change its face', !!c0 && !!c1 && c0.face === c1.face && /Show avatar/.test(c1.face || ''), `face before/after: ${c0 && c0.face} / ${c1 && c1.face}`);
      // on the namespace's own landing, signed out, the QR IS the page: no bars (so no corner QR, no top bar, no search, no
      // rail, no menu button), and Settings is the one control around it
      const atLanding = await page.evaluate((brandSelector) => ({
        corner: document.querySelectorAll(brandSelector).length,
        topBar: document.querySelectorAll('[data-gui-node-id="GUI.window.layout.bars.top"]').length,
        leftBar: document.querySelectorAll('aside.LeftSidebar').length,
        search: document.querySelectorAll('[data-gui-node-id*="search"]').length,
        settings: document.querySelectorAll('button[aria-label="Settings"]').length,
        cardQr: document.querySelectorAll('[data-qr-value]').length,
        path: window.location.pathname,
      }), BRAND);
      // GRO-37: Search sits at the top of the landing's column, above Settings (the only two controls around the QR.me)
      check('6.3 on the signed-out landing there is no chrome but Search and Settings: the QR.me is the page', atLanding.corner === 0 && atLanding.topBar === 0 && atLanding.leftBar === 0 && atLanding.search === 1 && atLanding.settings === 1 && atLanding.cardQr >= 1, JSON.stringify(atLanding));
      // Settings ENTERS a node of the namespace (QR.Position, with the themes): the page IS the namespace (Case 1), so the
      // node unfolds into the viewport -- a top bar with the bare arrow up the tree and the QR docked at its start, and
      // the node's view straight on the page below it. No floating card (that is Case 2, a namespace inside a site).
      // 2026-12-19: 🔍 and ⚙ are the root's own: they sit WITH the QR, in its row (touching its vertical band, beside it, 🔍
      // nearest), never in another corner
      const toolsBeside = await page.evaluate(() => {
        const box = (el) => el && el.getBoundingClientRect();
        const tools = box(document.querySelector('[data-gui-node-id="GUI.window.layout.landing.tools"]'));
        const qr = [...document.querySelectorAll('[data-qr-value]')].map(box).find((r) => r && r.width > 1);
        const search = box(document.querySelector('[data-gui-node-id="GUI.window.layout.landing.search"]'));
        const settings = box(document.querySelector('[data-gui-node-id="GUI.window.layout.landing.settings"]'));
        if (!tools || !qr || !search || !settings) return { missing: true };
        const sameRow = tools.top < qr.bottom && tools.bottom > qr.top;
        const gap = Math.min(Math.abs(tools.left - qr.right), Math.abs(qr.left - tools.right));
        const searchNearest = Math.abs((search.left + search.right) / 2 - (qr.left + qr.right) / 2) < Math.abs((settings.left + settings.right) / 2 - (qr.left + qr.right) / 2);
        return { sameRow, gap: Math.round(gap), searchNearest };
      });
      check('6.3 🔍 ⚙ sit with the QR, in its row, beside it, 🔍 nearest', toolsBeside.sameRow === true && toolsBeside.gap <= 24 && toolsBeside.searchNearest === true, JSON.stringify(toolsBeside));
      await page.evaluate(() => { window.__stayInSpa = 42; });
      // GRO-38: Settings is a LEVEL of the tree walked from the QR: the centred QR.me docks into its corner (the same anchor,
      // the one QR on screen), its capsule advances to the .GUI level (← beside the QR, then Position and Themes) and the
      // open node is drawn on the page. No top bar, no second QR, no floating card.
      await page.click('button[aria-label="Settings"]');
      await until(page, () => !!document.querySelector('[data-namespace-unfolded] [data-cleaker-unfolded]') && document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-level') === 'gui', null, 4000);
      await page.waitForTimeout(600);
      const unfoldedView = () => page.evaluate(() => {
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
        const back = document.querySelector('[data-qr-capsule-item="back"]');
        const qr = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
        const items = [...document.querySelectorAll('[data-qr-capsule-level="gui"] [data-qr-capsule-item]')];
        const qrR = qr && qr.getBoundingClientRect();
        const dist = (el) => { const r = el.getBoundingClientRect(); return Math.hypot((r.left + r.right) / 2 - (qrR.left + qrR.right) / 2, (r.top + r.bottom) / 2 - (qrR.top + qrR.bottom) / 2); };
        return {
          stay: window.__stayInSpa,
          path: window.location.pathname,
          topBar: document.querySelectorAll('[data-namespace-topbar], [data-gui-node-id="GUI.window.layout.bars.top"]').length,
          qrs: [...document.querySelectorAll('[data-qr-value]')].filter(visible).length,
          dockedQr: !!qr && visible(qr),
          back: !!back,
          upText: back ? back.textContent.replace(/arrow_back/g, '').trim() : null,
          upTitle: back ? back.getAttribute('title') : null,
          upLabel: back ? back.getAttribute('aria-label') : null,
          items: items.map((b) => b.getAttribute('data-qr-capsule-item')),
          firstNearest: items.length > 0 && !!qrR && items.every((b) => dist(items[0]) <= dist(b)),
          unnamed: items.filter((b) => !/^GUI\.window\.layout\.marks\.identity\.capsule\.gui\./.test(b.getAttribute('data-gui-node-id') || '')).length,
          node: document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node'),
          address: (document.querySelector('[data-qr-capsule-address]')?.textContent || '').replace(/\s+/g, ''),
          panels: document.querySelectorAll('[data-cleaker-panel]').length,
          ownBack: document.querySelectorAll('[data-cleaker-back]').length,
          settings: document.querySelectorAll('button[aria-label="Settings"]').length,
          settingsLit: document.querySelector('[data-qr-capsule-level="gui"] [data-qr-capsule-item="settings"]')?.getAttribute('aria-current') === 'page',
        };
      });
      const settingsOpen = await unfoldedView();
      check('6.3a Settings docks the ONE QR to its corner and unfolds the .GUI level from it: ⚙ lit (the open node stays on the path, as an open branch does), then Position and Themes (no ← : the QR is the way up), no top bar, no second QR, no card, no navigation',
        settingsOpen.stay === 42 && settingsOpen.path === atLanding.path && settingsOpen.topBar === 0 && settingsOpen.qrs === 1 && settingsOpen.dockedQr && !settingsOpen.back
          && JSON.stringify(settingsOpen.items) === JSON.stringify(['settings', 'position', 'themes']) && settingsOpen.settingsLit && settingsOpen.firstNearest && settingsOpen.unnamed === 0
          && settingsOpen.node === 'position' && /\.gui\/position$/.test(settingsOpen.address) && settingsOpen.panels === 0 && settingsOpen.ownBack === 0 && settingsOpen.settings === 1,
        JSON.stringify(settingsOpen));
      check('6.3a no back arrow in the icons: the way up is the path (the address root, the QR)', !settingsOpen.back && settingsOpen.upLabel === null, JSON.stringify({ back: settingsOpen.back }));
      await page.click('[data-qr-capsule-item="themes"]');
      // Themes is selected WITH Position (the level selects like the rail's branches): both views are drawn
      const bothOpen = await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes'
        && !!document.querySelector('[data-cleaker-unfolded] [data-theme-settings]') && !!document.querySelector('[data-cleaker-unfolded] [data-corner-choice]')
        && document.querySelector('[data-qr-capsule-item="position"]')?.getAttribute('aria-current') === 'page', null, 3000);
      check('6.3a the level selects like the rail\'s branches: Themes opens WITH Position, both lit and both drawn', bothOpen, 'both=' + bothOpen);
      // pressing the lit Position deselects it: Themes alone stays
      await page.click('[data-qr-capsule-item="position"]');
      const themesIn = await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes' && !!document.querySelector('[data-cleaker-unfolded] [data-theme-settings]') && !document.querySelector('[data-cleaker-unfolded] [data-corner-choice]'), null, 3000);
      // a press inside the node's own view never folds the tree
      await page.locator('[data-cleaker-unfolded] [data-theme-settings]').first().click({ position: { x: 4, y: 4 } }).catch(() => {});
      await page.waitForTimeout(300);
      const stillThemes = await page.evaluate(() => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes' && document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-level') === 'gui'
        && document.querySelector('[data-qr-capsule-item="themes"]')?.getAttribute('aria-current') === 'page');
      check('6.3a deselecting Position leaves .themes alone (active in the capsule), and a press inside the view keeps the tree open', themesIn && stillThemes, 'in=' + themesIn + ' stays=' + stillThemes);
      const atRoot = () => page.evaluate(() => ({
        stay: window.__stayInSpa,
        path: window.location.pathname,
        unfolded: document.querySelectorAll('[data-namespace-unfolded]').length,
        topBar: document.querySelectorAll('[data-namespace-topbar], [data-gui-node-id="GUI.window.layout.bars.top"]').length,
        panels: document.querySelectorAll('[data-cleaker-panel]').length,
        capsule: document.querySelectorAll('[data-qr-capsule]').length,
        settings: document.querySelectorAll('button[aria-label="Settings"]').length,
        cardQr: [...document.querySelectorAll('[data-qr-value]')].filter((el) => getComputedStyle(el).visibility !== 'hidden' && el.getBoundingClientRect().width > 1).length,
      }));
      const rootOk = (r) => r.stay === 42 && r.path === atLanding.path && r.unfolded === 0 && r.topBar === 0 && r.panels === 0 && r.capsule === 0 && r.settings === 1 && r.cardQr >= 1;
      // the address root climbs back to the root: the bare landing, the QR alone and centred again
      await page.click('[data-gui-tree-path] [data-address-part="root"]');
      await until(page, () => !document.querySelector('[data-namespace-unfolded]'), null, 4000);
      await page.waitForTimeout(400);
      const afterBack = await atRoot();
      check('6.3a the address root returns to the bare landing root: the QR.me centred again, no capsule, no top bar, no card, no navigation, no reload', rootOk(afterBack), JSON.stringify(afterBack));
      // and Escape does the same
      await page.click('button[aria-label="Settings"]');
      await until(page, () => !!document.querySelector('[data-namespace-unfolded]'), null, 4000);
      await page.keyboard.press('Escape');
      await until(page, () => !document.querySelector('[data-namespace-unfolded]'), null, 4000);
      await page.waitForTimeout(400);
      const afterEscape = await atRoot();
      check('6.3a Escape returns to the bare landing root the same way', rootOk(afterEscape), JSON.stringify(afterEscape));

      // three facts, kept apart
      check('6.4 service answered, no session, authority not verified are stated separately',
        /Service answered/.test(c0.title) && /No session/.test(c0.title) && /Authority not verified/.test(c0.title), c0.title);
      const kindNow = () => page.evaluate((brandSelector) => document.querySelector(brandSelector)?.getAttribute("data-monad-kind") ?? null, BRAND);
      const kindOf = () => atBars(() => page.evaluate((brandSelector) => document.querySelector(brandSelector)?.getAttribute('data-monad-kind') ?? null, BRAND));
      check('6.4b without a session the monad is not called yours', !/monad0/.test(c0.title) && (await kindOf()) === 'monad', `kind: ${await kindOf()} — ${c0.title}`);
      const v0 = await qrValues();
      check('6.5 the corner QR and the card QR name the same link', !!v0.badge && v0.badge === v0.card, `corner: ${v0.badge} card: ${v0.card}`);

      // another link selected: both follow it, together
      const selected = await selectLink(page, 'b.test');
      await page.waitForTimeout(800);
      const v1 = await qrValues();
      check('6.6 selecting B moves both codes to B, together', selected && !!v1.badge && v1.badge === v1.card && v1.badge !== v0.badge && /b\.test/.test(v1.badge || ''), `corner: ${v1.badge} card: ${v1.card}`);

      check('6.6b another link with no session is not monad0', !/monad0/.test((await atBars(corner)).title) && (await kindOf()) !== 'monad0', `kind: ${await kindOf()}`);

      // signing in through A is a fact about A: the session mark and the sentence appear, the answer statement does not change
      // (the card's own selection does not survive the trips to /users above: A starts again from a clean page)
      await page.goto(harness.origin + '/links.html?ns=a.test&transport=' + encodeURIComponent('http://a.test'));
      await openSignIn(page);
      await until(page, () => !!document.querySelector('input[type=password]'), null, 6000);
      const backA = (await cardTarget(page)).includes('a.test');
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      await signIn(page, 'ana', 'secret-a');
      const inA = await signedInAs(page);
      const c2 = await corner();
      const mark = await page.locator('[data-gui-node-id="GUI.window.layout.bars.left.session"]').count();
      check('6.7 a session is its own mark and sentence, apart from the answer', backA && inA && mark === 1 && /Signed in as ana\.a\.test/.test(c2.title) && /Service answered/.test(c2.title), c2 ? c2.title : '');
      check('6.7b signed in on the monad that answers for this namespace: it says so, as its own fact', /Signed in as ana\.a\.test · Your monad0 · Authority not verified/.test(c2.title) && (await kindNow()) === 'monad0', `kind: ${await kindNow()} — ${c2.title}`);
      // A's session is A's: selecting B, which has none, does not make B monad0; coming back to A finds it again
      await selectLink(page, 'b.test');
      await page.waitForTimeout(600);
      check('6.7c with A signed in, B (no session of its own) is still not monad0', (await kindNow()) === 'monad' && !/monad0/.test((await corner()).title), `kind: ${await kindNow()}`);
      await selectLink(page, 'a.test');
      await page.waitForTimeout(600);
      check('6.7d back on A: monad0 again', (await kindNow()) === 'monad0', `kind: ${await kindNow()}`);
      // each control does one thing (GRO-37: signed in here the shell starts collapsed -- the docked QR alone -- and its
      // capsule's ⤢ opens the expanded stage, the full bars): the bar's arrow never navigates, the QR folds the shell back
      const noBars = await page.evaluate(() => ({ top: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]'), left: !!document.querySelector('aside.LeftSidebar'), stage: document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]')?.getAttribute('data-shell-stage') }));
      check('6.9a signed in, the shell starts open as railview (GRO-43): no top bar, no left bar, the QR with its entries displayed', !noBars.top && !noBars.left && noBars.stage === 'railview', JSON.stringify(noBars));
      await page.evaluate(() => { window.history.pushState({}, '', '/users'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await page.waitForTimeout(400);
      if (await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') !== 'open')) await page.click(BRAND);
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="expand"]').click().catch(() => {});
      await until(page, () => !!document.querySelector('aside.LeftSidebar'), null, 3000);
      await page.waitForTimeout(400);
      const arrowBeforeNav = await page.evaluate(() => {
        const arrow = document.querySelector('button[aria-label="Expand sidebar"], button[aria-label="Collapse sidebar"]');
        const brand = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
        return { exists: !!arrow, apart: !!arrow && !!brand && !brand.contains(arrow) && !arrow.contains(brand), state: arrow && arrow.getAttribute('aria-label'), stage: brand && brand.getAttribute('data-shell-stage'), top: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]'), path: window.location.pathname };
      });
      check('6.9 ⤢ opens the expanded stage (top bar + the bar open); the arrow is its own control, apart from the brand', arrowBeforeNav.exists && arrowBeforeNav.apart && arrowBeforeNav.state === 'Collapse sidebar' && arrowBeforeNav.stage === 'expanded' && arrowBeforeNav.top && arrowBeforeNav.path === '/users', JSON.stringify(arrowBeforeNav));
      const pathBeforeArrow = await page.evaluate(() => window.location.pathname);
      await page.click('button[aria-label="Collapse sidebar"]');
      await page.waitForTimeout(300);
      const afterArrow = await page.evaluate(() => ({ state: document.querySelector('button[aria-label="Expand sidebar"]')?.getAttribute('aria-label') || null, path: window.location.pathname }));
      // GRO-42 (t179u): signed in, the expanded bar's < chevron goes back to railview, the tree still open (not folded)
      const chev = await page.evaluate(() => ({ stage: document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]')?.getAttribute('data-shell-stage') || null, cap: document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') || null, bars: !!document.querySelector('aside.LeftSidebar') }));
      check('6.10 the expanded < chevron goes back to railview with the tree open, and does not navigate', pathBeforeArrow === '/users' && chev.stage === 'railview' && chev.cap === 'open' && !chev.bars && afterArrow.path === '/users', JSON.stringify(chev) + ', path ' + pathBeforeArrow + ' -> ' + afterArrow.path);
      await page.keyboard.press('Shift');
      await page.focus(BRAND);
      const outline = await page.evaluate((brandSelector) => getComputedStyle(document.querySelector(brandSelector)).outlineStyle, BRAND);
      check('6.3b away from the landing, keyboard focus on the brand is visible', outline !== 'none', 'outline: ' + outline);
      await page.click(BRAND);
      await page.waitForTimeout(500);
      const afterBrand = await page.evaluate((brandSelector) => ({
        bar: !!document.querySelector('aside.LeftSidebar'),
        top: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]'),
        path: window.location.pathname,
        stage: document.querySelector(brandSelector)?.getAttribute('data-shell-stage') || null,
      }), BRAND);
      check('6.11 in the expanded stage the QR folds the shell back to collapsed and does not navigate', !afterBrand.bar && !afterBrand.top && afterBrand.stage === 'collapsed' && afterBrand.path === '/users', JSON.stringify(afterBrand));
      check('6.8 nothing drawn claims verified authority', !/authority verified|Authority: verified/i.test(c2.title.replace(/Authority not verified/, '')) && /Authority not verified/.test(c2.title));
      await context.close();
    }

    // ── 6b. A narrow window: the bar is a drawer, and it replaces the top bar's left end instead of sitting under it ──────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a], { viewport: { width: 500, height: 800 } });
      const opener = page.locator('button[aria-label="Open navigation"]');
      // the signed-out landing is bare: no opener, no bar, only Settings; the drawer belongs to the routes that have bars
      check('6.12a narrow window, signed-out landing: no bar and no opener, only Settings', (await opener.count()) === 0 && (await page.locator('aside.LeftSidebar').count()) === 0 && (await page.locator('button[aria-label="Settings"]').count()) === 1, `openers: ${await opener.count()}`);
      await page.evaluate(() => { window.history.pushState({}, '', '/users'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await page.waitForTimeout(500);
      check('6.12 narrow window: the bar is off and its opener is the standard button', (await opener.count()) === 1 && (await page.locator('aside.LeftSidebar').count()) === 0, `openers: ${await opener.count()}`);
      await opener.click();
      await page.waitForTimeout(700);
      const m = await page.evaluate(() => {
        const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
        const drawer = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left"]');
        const header = drawer && drawer.querySelector('header');
        const top = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]');
        const label = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top.namespace"]');
        const lr = R(label);
        const at = lr ? document.elementFromPoint(lr.x + 4, (lr.y + lr.b) / 2) : null;
        return { drawer: R(drawer), header: R(header), top: R(top), label: lr, vh: window.innerHeight, coveredByDrawer: !!(at && at.closest('[data-gui-node-id="GUI.window.layout.bars.left"]')) };
      });
      check('6.13 the open drawer starts at the top of the window and takes its whole height', !!m.drawer && m.drawer.y === 0 && Math.abs(m.drawer.h - m.vh) < 1, m.drawer ? `y=${m.drawer.y} h=${m.drawer.h} (window ${m.vh})` : 'no drawer');
      check('6.14 its header is the top bar\'s row: one header, not a second one under it', !!m.header && !!m.top && Math.abs(m.header.y - m.top.y) < 1 && Math.abs(m.header.b - m.top.b) < 2, m.header && m.top ? `header ${m.header.y}-${m.header.b}, top bar ${m.top.y}-${m.top.b}` : 'missing');
      check('6.15 the top bar\'s own location label is not drawn over the drawer\'s header', m.coveredByDrawer, m.label ? `label at x=${m.label.x}: ${m.coveredByDrawer ? 'under the drawer' : 'visible'}` : 'no label');
      await context.close();
    }

    // ── 7. Two namespaces on ONE transport: the code recovers WHICH one, not only the door ──────────────────────────
    {
      // The door is the namespace `door.test`; `b.local` and `c.local` are other names the same door serves.
      const door = fakeMonad({ origin: 'http://door.test', namespace: 'door.test' });
      const { context, page } = await open(browser, harness, [door], { ns: 'door.test', transport: 'http://door.test' });
      const values = () => page.evaluate(() => {
        const all = [...document.querySelectorAll('[data-qr-value]')];
        const badge = all.find((e) => e.getAttribute('data-gui-node-id') === 'GUI.window.layout.bars.top.position');
        const card = all.find((e) => e !== badge);
        // the signed-out landing has no bars, hence no corner code: the card's is the one code (6.5/6.6 tie it to the corner's)
        const cardValue = card ? card.getAttribute('data-qr-value') : null;
        return { badge: badge ? badge.getAttribute('data-qr-value') : cardValue, card: cardValue };
      });
      // what a scanner can recover: the parameter when present, otherwise the host
      const recover = (v) => { try { const u = new URL(v); return { namespace: u.searchParams.get('namespace') || u.hostname, door: u.origin }; } catch { return null; } };
      const first = await values();
      const pick = async (ns) => { const ok = await selectLink(page, ns); await page.waitForTimeout(700); return ok ? values() : null; };
      const b = await pick('b.local');
      const c = await pick('c.local');
      check('7.1 B and C share the transport, so the door is the same', !!b && !!c && recover(b.badge)?.door === recover(c.badge)?.door && recover(b.badge)?.door === recover(first.badge)?.door,
        `${b && b.badge} | ${c && c.badge}`);
      check('7.2 yet the codes differ: each carries its own namespace', !!b && !!c && b.badge !== c.badge && b.badge !== first.badge && c.badge !== first.badge);
      check('7.3 the corner code gives back the selected namespace', recover(b && b.badge)?.namespace === 'b.local' && recover(c && c.badge)?.namespace === 'c.local',
        `${recover(b && b.badge)?.namespace} / ${recover(c && c.badge)?.namespace}`);
      check('7.4 the card code gives back the same namespace', !!b && !!c && b.card === b.badge && c.card === c.badge && recover(c.card)?.namespace === 'c.local');
      check('7.5 and the first link still names itself', recover(first.badge)?.namespace === 'door.test' && first.badge === first.card, first.badge || '');
      const back = await pick('door.test');
      check('7.6 going back returns to the first code exactly', !!back && back.badge === first.badge, `${back && back.badge}`);
      await context.close();
    }

    // ── 8. Two old vaults of one name hold different identities: the card shows the conflict and asks ─────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a]);
      const pw = 'a-long-secret-1';
      const vaultModule = `/@fs${path.join(root, 'src/core/identity/localIdentityVault.ts')}`;
      await page.evaluate(async ({ password, vaultModule }) => {
        const m = await import(/* @vite-ignore */ vaultModule);
        await m.saveLocalIdentityVault('vik.a.test', new Uint8Array(32).fill(0x31), password);
        await m.saveLocalIdentityVault('vik.a.test:8080', new Uint8Array(32).fill(0x42), password);   // legacy key, another identity
      }, { password: pw, vaultModule });
      const before = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith('this.me.identity-vault:')).sort().map((k) => [k, localStorage.getItem(k)])));
      a.reset();
      await fillCredentials(page, 'vik', pw);
      await page.click('button:has-text(".me"):not([disabled])', { timeout: 3000 });
      const shown = await until(page, () => !!document.querySelector('[data-gui-node-id$=".vault-conflict"] button'), null, 4000);
      const buttons = shown ? await page.locator('[data-gui-node-id$=".vault-conflict"] button').count() : 0;
      check('8.1 two vaults with different identities: the card lists both and asks', shown && buttons === 2, `choices shown: ${buttons}`);
      check('8.2 nothing was sent while it was undecided', a.count(/POST \/claims\/signIn/) === 0, `sign-ins: ${a.count(/POST \/claims\/signIn/)}`);
      check('8.3 not signed in, and the stored vaults were not touched',
        !(await hasSignOut(page)) &&
        (await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter((k) => k.startsWith('this.me.identity-vault:')).sort().map((k) => [k, localStorage.getItem(k)])))) === before);
      if (shown) {
        await page.locator('[data-gui-node-id$=".vault-conflict"] button').first().click();
        const inNow = await signedInAs(page);
        check('8.4 choosing one signs in with that identity', inNow && a.count(/POST \/claims\/signIn/) > 0);
      }
      await context.close();
    }

    // ── 9. A written door that contradicts the transport of the link: reported, nothing sent ───────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test:7000', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a], { ns: 'a.test', transport: 'http://a.test:7000' });
      const selected = await selectLink(page, 'a.test:9999');             // the root, written with ANOTHER port than the link's
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      a.reset();
      await fillCredentials(page, 'zed', 'a-long-secret-1');
      await page.click('button:has-text(".me"):not([disabled])', { timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(800);
      const text = await bodyText(page);
      check('9.1 the card names the contradiction instead of choosing a door', selected && /port 9999/.test(text) && /port 7000/.test(text), text.match(/The address names[^.]*\./)?.[0] || `form shown: ${selected}`);
      check('9.2 nothing was sent for it', a.count(/POST \/claims\/signIn/) === 0, `sign-ins: ${a.count(/POST \/claims\/signIn/)}`);
      await context.close();
    }

    // ── 10. The mechanism is said BEFORE anything is signed ─────────────────────────────────────────────────────────────
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a]);
      const vaultModule = `/@fs${path.join(root, 'src/core/identity/localIdentityVault.ts')}`;
      await page.evaluate(async ({ vaultModule }) => {
        const m = await import(/* @vite-ignore */ vaultModule);
        await m.saveLocalIdentityVault('saved.a.test:8080', new Uint8Array(32).fill(0x77), 'a-long-secret-1');   // a legacy key
      }, { vaultModule });
      a.reset();
      await page.fill('input[aria-label="Username"]', 'nobody');
      const none = await page.locator('[data-gui-node-id$=".mechanism"]').first().innerText().catch(() => '');
      check('10.1 no saved key: it says the derived identity will be used, before signing', /signing in with name & secret/.test(none), none);
      await page.fill('input[aria-label="Username"]', 'saved');
      const saved = await page.locator('[data-gui-node-id$=".mechanism"]').first().innerText().catch(() => '');
      check('10.2 a saved key (even under a legacy spelling): it says that one will be used', /saved key on this device/.test(saved) && !/No saved key/.test(saved), saved);
      check('10.3 saying it sent nothing', a.count(/POST \/claims\/signIn/) === 0);
      await context.close();
    }

    // ── 11. A first sign-in the server refuses: the card says so (it used to stay silent) ─────────────────────────────
    // The refusal is stored under the link the attempt opens; before any link is selected the card read only the
    // selected (empty) one, so a 403/404 from /claims/signIn showed nothing (2026-11-12, www.cleaker.me in Chrome).
    for (const [label, withVault, expected] of [
      ['with a saved key', true, /couldn't open this identity/i],
      ['without a saved key', false, /couldn't verify that account on this browser/i],
    ]) {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      a.refuseOpen = { status: 403, error: 'CLAIM_VERIFICATION_FAILED' };
      const { context, page } = await open(browser, harness, [a]);
      if (withVault) {
        const vaultModule = `/@fs${path.join(root, 'src/core/identity/localIdentityVault.ts')}`;
        await page.evaluate(async ({ vaultModule }) => {
          const m = await import(/* @vite-ignore */ vaultModule);
          await m.saveLocalIdentityVault('stale.a.test', new Uint8Array(32).fill(0x55), 'stale-secret-1');
        }, { vaultModule });
      }
      a.reset();
      await signIn(page, 'stale', 'stale-secret-1');
      const sent = await until(page, () => true, null, 50).then(() => a.count(/POST \/claims\/signIn/));
      const shown = await until(page, (re) => new RegExp(re, 'i').test(document.body.innerText), expected.source, 4000);
      const text = await bodyText(page);
      check(`11.${withVault ? 1 : 2} ${label}: a refused sign-in shows why`, shown,
        shown ? '' : `server answered 403 to ${a.count(/POST \/claims\/signIn/)} sign-in(s) (sent ${sent}); card text: ${text.replace(/\s+/g, ' ').slice(0, 160)}`);
      const usable = await canSubmit(page);
      check(`11.${withVault ? 3 : 4} ${label}: not signed in, the form is usable again`,
        !(await hasSignOut(page)) && usable, (await hasSignOut(page)) ? 'shows a session' : usable ? '' : 'submit stays disabled');
      await context.close();
    }

    // -- 12. The bare signed-out landing: the QR.me alone; pushing it shows only Username; confirming it unfolds the rest -----
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await routeMonads(context, [a]);
      const page = await context.newPage();
      page.on('pageerror', () => {});
      await page.goto(harness.origin + '/links.html?ns=a.test&transport=' + encodeURIComponent('http://a.test'));
      const door = page.locator('[data-gui-node-id="GUI.window.layout.content.landing.submit"]');
      const qrBox = page.locator('[data-gui-node-id="GUI.window.layout.content.landing.qr"]');
      await until(page, () => !!document.querySelector('[data-gui-node-id="GUI.window.layout.content.landing.qr"]'), null, 8000);
      await page.waitForTimeout(400);
      const state = () => page.evaluate(() => ({
        user: document.querySelectorAll('input[aria-label="Username"]').length,
        placeholder: document.querySelector('input[aria-label="Username"]')?.getAttribute('placeholder') ?? null,
        next: document.querySelectorAll('[data-gui-node-id$=".username.next"]').length,
        secret: document.querySelectorAll('input[type=password]').length,
        submit: document.querySelectorAll('[data-gui-node-id="GUI.window.layout.content.landing.submit"]').length,
        register: document.querySelectorAll('[data-gui-node-id$=".register"]').length,
        recover: document.querySelectorAll('[data-gui-node-id$=".recover"]').length,
        qr: document.querySelectorAll('[data-qr-value]').length,
        focus: document.activeElement?.getAttribute('aria-label'),
        expanded: document.querySelector('[data-gui-node-id="GUI.window.layout.content.landing.submit"]')?.getAttribute('aria-expanded') ?? null,
        disabled: document.querySelector('[data-gui-node-id="GUI.window.layout.content.landing.submit"]')?.hasAttribute('disabled') ?? null,
        // The QR grows from its own centre (128 -> 161px) as .me opens, so the thing that must not move is its centre.
        top: (() => { const r = document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect(); return r ? r.top + r.height / 2 : null; })(),
      }));
      const closed = await state();
      check('12.1 at first the bare landing shows the QR.me alone: no .me button, Username, Secret, Claim or Recover', closed.user === 0 && closed.secret === 0 && closed.register === 0 && closed.recover === 0 && closed.submit === 0 && closed.qr >= 1, JSON.stringify(closed));
      check('12.2 the QR is the one control of the closed door', (await qrBox.count()) === 1);
      await qrBox.click();
      await until(page, () => !!document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(500);
      const stage1 = await state();
      check('12.3 pushing the QR shows Username with Claim and Recover under it: no Secret, no .me submit', stage1.user === 1 && stage1.secret === 0 && stage1.submit === 0 && stage1.register === 1 && stage1.recover === 1, JSON.stringify(stage1));
      check('12.3b the Username field says "Type a username..." and the focus lands in it', stage1.placeholder === 'Type a username...' && stage1.focus === 'Username', JSON.stringify({ placeholder: stage1.placeholder, focus: stage1.focus }));
      check('12.3c with nothing typed there is no arrow to continue', stage1.next === 0, 'next: ' + stage1.next);
      await page.keyboard.press('Enter');
      await page.waitForTimeout(300);
      const emptyEnter = await state();
      check('12.3d Enter with an empty Username stays on Username alone', emptyEnter.user === 1 && emptyEnter.secret === 0, JSON.stringify(emptyEnter));
      await page.keyboard.press('Escape');
      await until(page, () => !document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(300);
      const escaped = await state();
      check('12.3e Escape on Username alone closes the door back to the QR alone', escaped.user === 0 && escaped.submit === 0, JSON.stringify(escaped));
      await qrBox.click();
      await until(page, () => !!document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.fill('input[aria-label="Username"]', 'ana');
      await page.waitForTimeout(200);
      const typed = await state();
      check('12.3f a typed Username shows the arrow to continue, still without Secret', typed.next === 1 && typed.secret === 0, JSON.stringify(typed));
      await page.keyboard.press('Enter');
      const opened = await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      await page.waitForTimeout(500);
      const after = await state();
      check('12.4 Enter with a Username unfolds Secret and .me; Claim and Recover stay', opened && after.user === 1 && after.secret === 1 && after.submit === 1 && after.register === 1 && after.recover === 1 && after.expanded === 'true', JSON.stringify(after));
      check('12.4b the focus lands in Secret', after.focus === 'Secret', 'focus: ' + after.focus);
      check('12.4c the QR centre stays where it was through the door, Username and Secret', [stage1.top, after.top].every((t) => t != null && Math.abs(t - closed.top) <= 1), 'tops: ' + [closed.top, stage1.top, after.top].join(', '));
      check('12.5 once open, .me is the ordinary submit: disabled until Username and Secret are filled', after.disabled === true);
      check('12.6 opening the options signs nothing in', a.count(/POST \/claims\/signIn/) === 0 && a.opened.length === 0, 'sign-ins: ' + a.count(/POST \/claims\/signIn/));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const back = await state();
      check('12.6b Escape in the opened form goes back to Username alone, keeping what was typed', back.user === 1 && back.secret === 0 && back.submit === 0 && (await page.inputValue('input[aria-label="Username"]')) === 'ana', JSON.stringify(back));
      await page.locator('[data-gui-node-id$=".username.next"]').click();
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      await page.waitForTimeout(300);
      const again = await state();
      check('12.6c the arrow in Username unfolds Secret again, focused', again.secret === 1 && again.focus === 'Secret', JSON.stringify(again));
      // Collapsing back to .me: a second click on the QR, or a click on the empty background.
      const bg = () => page.mouse.click(40, 40);
      await page.locator('input[type=password]').click();
      await page.locator('input[aria-label="Username"]').click();
      await page.waitForTimeout(250);
      const inside = await state();
      check('12.8a clicking inside the form (Secret, Username) does not collapse it', inside.secret === 1 && inside.submit === 1 && inside.register === 1, JSON.stringify(inside));
      await bg();
      await until(page, () => !document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(400);
      const bgClosed = await state();
      check('12.8b a click on the empty background closes the opened form back to the QR alone', bgClosed.user === 0 && bgClosed.secret === 0 && bgClosed.submit === 0, JSON.stringify(bgClosed));
      check('12.8c ...and the QR centre stays where it was', bgClosed.top != null && Math.abs(bgClosed.top - closed.top) <= 1, 'tops: ' + closed.top + ', ' + bgClosed.top);
      await qrBox.click();
      await until(page, () => !!document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(400);
      await page.fill('input[aria-label="Username"]', 'ana');
      await page.waitForTimeout(200);
      await page.locator('[data-gui-node-id$=".username.next"]').click();
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      await page.waitForTimeout(300);
      const arrowInside = await state();
      check('12.8d clicking the arrow in Username opens Secret and does not collapse', arrowInside.secret === 1 && arrowInside.submit === 1, JSON.stringify(arrowInside));
      await bg();
      await until(page, () => !document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(300);
      // QR: the first push expands it and opens Username; the second compacts both back
      await qrBox.click();
      await until(page, () => !!document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(500);
      const qrOpen = await state();
      const qrOpenW = await page.evaluate(() => document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect().width ?? null);
      check('12.9a the first click on the QR opens Username alone', qrOpen.user === 1 && qrOpen.secret === 0 && qrOpen.submit === 0, JSON.stringify(qrOpen) + ' qr width ' + qrOpenW);
      await qrBox.click();
      await until(page, () => !document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(600);
      const qrClosed = await state();
      const qrClosedW = await page.evaluate(() => document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect().width ?? null);
      check('12.9b a second click on the QR compacts Username away', qrClosed.user === 0 && qrClosed.submit === 0, JSON.stringify(qrClosed));
      check('12.9c ...and compacts the QR back to its resting size', qrClosedW != null && Math.abs(qrClosedW - 128) <= 1 && qrOpenW > 128, 'qr widths: open ' + qrOpenW + ', after ' + qrClosedW);
      check('12.9d ...and the QR centre stays where it was', qrClosed.top != null && Math.abs(qrClosed.top - closed.top) <= 1, 'tops: ' + closed.top + ', ' + qrClosed.top);
      // background click on Username alone
      await qrBox.click();
      await until(page, () => !!document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(300);
      await page.locator('input[aria-label="Username"]').click();
      await page.waitForTimeout(200);
      const userInside = await state();
      check('12.9f clicking inside Username does not collapse it', userInside.user === 1 && userInside.submit === 0, JSON.stringify(userInside));
      await bg();
      await until(page, () => !document.querySelector('input[aria-label="Username"]'), null, 3000);
      await page.waitForTimeout(300);
      const bgClosed1 = await state();
      check('12.9g a click on the empty background closes Username alone back to the QR alone', bgClosed1.user === 0 && bgClosed1.submit === 0, JSON.stringify(bgClosed1));
      // Settings does not count as background: it is a control
      await openSignIn(page);
      await until(page, () => !!document.querySelector('input[type=password]'), null, 3000);
      await page.fill('input[aria-label="Username"]', 'ana');
      await page.fill('input[type=password]', 'secret-a');
      await door.click();
      const inA = await signedInAs(page);
      check('12.7 filled in, .me submits and signs in', inA && a.opened.includes('ana.a.test'), 'opened: ' + (a.opened.join(',') || '-'));
      await context.close();
    }

    // ── 13. The QR's editor takes the whole `me://` address: namespace, semantic path and transport, all or nothing ───
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      const ring = () => page.evaluate(() => ([...document.querySelectorAll('svg text')].map((t) => t.textContent || '').find((t) => /\S/.test(t)) || '').replace(/\s+/g, ' ').trim());
      const editorOpen = () => page.locator(EDIT_INPUT).count().then((n) => n > 0);
      const cardQr = () => page.evaluate(() => [...document.querySelectorAll('[data-qr-value]')].map((e) => e.getAttribute('data-qr-value')).find((v) => v) || '');
      const qrBox = () => page.evaluate(() => { const r = document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect(); return r ? [r.x, r.y, r.width, r.height].join(',') : ''; });

      // it opens on top of the QR with the whole address, selected; nothing around it moves
      // the QR settles first (the open door grows it on a 320ms curve): measured once two readings agree
      const stableBox = async () => { let prev = await qrBox(); for (let i = 0; i < 20; i += 1) { await page.waitForTimeout(150); const next = await qrBox(); if (next === prev) return next; prev = next; } return prev; };
      const boxBefore = await stableBox();
      let input = await openAddressEditor(page);
      const opened = input ? await input.evaluate((e) => ({ tag: e.tagName, value: e.value, all: e.selectionStart === 0 && e.selectionEnd === e.value.length, focused: document.activeElement === e, aria: e.getAttribute('aria-label') })) : null;
      check('13.0 the pencil turns the QR into its text: the whole me:// expression (namespace and surface), selected, in a textarea', !!opened && opened.tag === 'TEXTAREA' && (opened.value === 'me://a.test' || opened.value.startsWith('me://a.test @ ')) && opened.all && opened.focused && opened.aria === 'Edit .me address', JSON.stringify(opened));
      const centred = await page.evaluate(() => {
        const f = document.querySelector('[data-gui-node-id$=".namespace.edit.form"]')?.getBoundingClientRect();
        const q = document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect();
        return f && q ? { dx: Math.abs((f.x + f.width / 2) - (q.x + q.width / 2)), dy: Math.abs((f.y + f.height / 2) - (q.y + q.height / 2)), dw: Math.abs(f.width - q.width), dh: Math.abs(f.height - q.height) } : null;
      });
      const boxOpen = await stableBox();
      check('13.1 the square takes the QR face\'s own footprint (same centre and size) and the QR does not move', !!centred && centred.dx < 1 && centred.dy < 1 && centred.dw < 1 && centred.dh < 1 && boxOpen === boxBefore, JSON.stringify(centred) + ' qr ' + boxBefore + ' -> ' + boxOpen);
      // copy: the square carries a copy button; it copies and says so, and the square stays open
      const draft = await input.inputValue();
      await page.locator('button[aria-label="Copy .me address"]').click();
      await until(page, () => document.querySelector('[data-gui-node-id$=".namespace.edit.copy"]')?.getAttribute('data-copied') === 'true', null, 1500);
      const copied = await page.evaluate(() => document.querySelector('[data-gui-node-id$=".namespace.edit.copy"]')?.getAttribute('data-copied'));
      check('13.10 Copy .me address copies the expression (tick shown) without closing the square', copied === 'true' && (await editorOpen()) && (await input.inputValue()) === draft, 'copied: ' + copied);

      // Escape cancels: the editor closes, nothing changes, the door behind it stays as it was
      const usernameBefore = await page.locator('input[aria-label="Username"]').count();
      await input.fill('me://b.test/nowhere');
      await input.press('Escape');
      await page.waitForTimeout(200);
      check('13.2 Escape cancels: nothing applied, the form behind stays', !(await editorOpen()) && /^a\.test/.test(await ring()) && (await page.locator('input[aria-label="Username"]').count()) === usernameBefore, 'ring: ' + (await ring()).slice(0, 40));

      // invalid: refused with a reason, the editor stays open, nothing applied
      input = await openAddressEditor(page);
      const aOpensBefore = a.calls.length;
      await input.fill('me://b .test/x');
      await input.press('Enter');
      await page.waitForTimeout(250);
      const reason = await page.evaluate(() => document.querySelector('[data-gui-node-id$=".namespace.edit.error"]')?.textContent || '');
      check('13.3 an invalid address is refused with a reason and changes nothing', (await editorOpen()) && /space/i.test(reason) && /^a\.test/.test(await ring()), 'reason: ' + reason + ' ring: ' + (await ring()).slice(0, 30));
      await input.press('Escape');

      // Enter with the expression as it was: nothing to apply, the square closes and the QR is back as it was
      input = await openAddressEditor(page);
      const ringUnchanged = await ring();
      await input.press('Enter');
      await page.waitForTimeout(250);
      const errUnchanged = await page.evaluate(() => document.querySelector('[data-gui-node-id$=".namespace.edit.error"]')?.textContent || '');
      check('13.11 Enter on the unchanged expression closes cleanly: no error, nothing changed', !(await editorOpen()) && !errUnchanged && (await ring()) === ringUnchanged, 'ring: ' + (await ring()).slice(0, 40) + ' err: ' + errUnchanged);

      // me://b.test: the namespace alone, clean
      await selectLink(page, 'me://b.test');
      await until(page, () => [...document.querySelectorAll('svg text')].some((t) => /^b\.test/.test((t.textContent || '').trim())), null, 3000);
      check('13.4 me://b.test selects b.test (the scheme is not part of the namespace)', /^b\.test(?![\w.])/.test(await ring()) && !/me:\/\//.test(await ring()), 'ring: ' + (await ring()).slice(0, 40));

      // me://b.test/netget: the path reaches the ring AND the view's position (top bar), the URL does not move
      const urlBefore = await page.evaluate(() => window.location.pathname + window.location.search);
      await selectLink(page, 'me://b.test/netget');
      await until(page, () => [...document.querySelectorAll('svg text')].some((t) => /b\.test\/netget/.test(t.textContent || '')), null, 3000);
      const ringPath = await ring();
      const urlAfter = await page.evaluate(() => window.location.pathname + window.location.search);
      check('13.5 me://b.test/netget: the QR ring shows b.test/netget and the URL stays', /^b\.test\/netget/.test(ringPath) && urlAfter === urlBefore, 'ring: ' + ringPath.slice(0, 40) + ' url: ' + urlAfter);
      input = await openAddressEditor(page);
      const reopened = input ? await input.inputValue() : '';
      await input?.press('Escape');
      check('13.6 reopening shows the address as it is now', /^me:\/\/b\.test\/netget(?: @ |$)/.test(reopened), reopened);
      await page.evaluate(() => { window.history.pushState({}, '', '/users'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await until(page, () => /b\.test\/netget/.test(document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]')?.textContent || document.body.innerText), null, 3000);
      const topBar = await page.evaluate(() => (document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]')?.textContent || '') + ' | ' + document.body.innerText);
      check('13.7 ...and the view position (top bar) is at b.test/netget too', /b\.test\/netget/.test(topBar), topBar.replace(/\s+/g, ' ').slice(0, 80));
      await page.evaluate(() => { window.history.pushState({}, '', '/.me' + window.location.search); window.dispatchEvent(new PopStateEvent('popstate')); });
      await page.waitForTimeout(400);
      await context.close();
    }
    {
      // b.test @ host: the surface names the transport; the namespace stays b.test
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const b = fakeMonad({ origin: 'http://b.test', namespace: 'b.test' });
      const { context, page } = await open(browser, harness, [a, b]);
      const ring = () => page.evaluate(() => ([...document.querySelectorAll('svg text')].map((t) => t.textContent || '').find((t) => /\S/.test(t)) || '').replace(/\s+/g, ' ').trim());
      await selectLink(page, 'b.test @ http://a.test');
      await until(page, () => [...document.querySelectorAll('[data-qr-value]')].some((e) => /namespace=b\.test/.test(e.getAttribute('data-qr-value') || '')), null, 3000);
      const value = await page.evaluate(() => [...document.querySelectorAll('[data-qr-value]')].map((e) => e.getAttribute('data-qr-value')).find((v) => v) || '');
      check('13.8 b.test @ http://a.test: the link is b.test, reached through a.test', /^http:\/\/a\.test\/?\?namespace=b\.test$/.test(value) && /^b\.test/.test(await ring()) && !/@ http/.test((await ring()).split(' @ ')[0]), 'qr: ' + value + ' ring: ' + (await ring()).slice(0, 30));
      const input = await openAddressEditor(page);
      const reopened = input ? await input.inputValue() : '';
      await input?.press('Escape');
      check('13.9 the editor gives the address back with its surface', reopened === 'me://b.test @ "http://a.test"', reopened);
      await context.close();
    }

    // ── 14. The perimeter splits identity from expression: namespace (primary) Top→Right, /path and @ surface (secondary) Left→Bottom ───
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a]);
      const qrBox = () => page.evaluate(() => { const r = document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } : null; });
      const stable = async () => { let prev = JSON.stringify(await qrBox()); for (let i = 0; i < 20; i += 1) { await page.waitForTimeout(150); const next = JSON.stringify(await qrBox()); if (next === prev) return JSON.parse(next); prev = next; } return JSON.parse(prev); };
      const perimeter = () => page.evaluate(() => {
        const text = [...document.querySelectorAll('svg text[data-perimeter-mode]')].find((t) => /\S/.test(t.textContent || ''));
        if (!text) return null;
        const part = (name) => text.querySelector('tspan[data-gui-part="' + name + '"]');
        const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
        const ns = part('namespace'), path = part('path');
        const paths = [...text.querySelectorAll('textPath')].map((p) => ((p.getAttribute('href') || p.getAttribute('xlink:href') || '').endsWith('-identity') ? 'identity' : 'expression'));
        return { mode: text.getAttribute('data-perimeter-mode'), ns: ns && ns.textContent, path: path && path.textContent, nsFill: ns && ns.getAttribute('fill'), pathFill: path && path.getAttribute('fill'), nsRect: rect(ns), pathRect: rect(path), paths };
      });
      const apply = async (address) => { await selectLink(page, address); await page.waitForTimeout(450); };
      const before = await stable();

      // a long address: the identity is promoted to Top→Right, whole; the expression keeps Left→Bottom
      await apply('me://a.test/keys/paypal/sandbox @ "http://a.test/some/very/long/surface/path/that/cannot/fit"');
      const split = await perimeter();
      const q = await stable();
      check('14.1 a long address splits: identity on its own top run, the expression on the original bottom→right run', !!split && split.mode === 'split' && split.paths.join() === 'identity,expression', JSON.stringify(split && { mode: split.mode, paths: split.paths }));
      check('14.2 the identity is never truncated: a.test whole', !!split && split.ns === 'a.test' && !/…/.test(split.ns), JSON.stringify(split && split.ns));
      check('14.3 identity is primary, path / surface secondary: two different colours', !!split && !!split.nsFill && !!split.pathFill && split.nsFill !== split.pathFill, split && split.nsFill + ' vs ' + split.pathFill);
      check('14.4 the expression carries /path and @ surface, the identity carries neither', !!split && /^\/keys\//.test(split.path || '') && /@/.test(split.path || '') && !/[\/@]/.test(split.ns || ''), JSON.stringify(split && split.path));
      check('14.5 identity sits on the top edge, above the QR; the expression runs under it and up the right edge', !!split && !!q && split.nsRect.b <= q.y + 1 && split.pathRect.b > q.y + q.h && split.pathRect.r > q.x + q.w, split && q && 'identity bottom ' + split.nsRect.b.toFixed(1) + ' vs QR top ' + q.y.toFixed(1) + '; expression bottom ' + split.pathRect.b.toFixed(1) + ' right ' + split.pathRect.r.toFixed(1) + ' vs QR ' + (q.y + q.h).toFixed(1) + ' / ' + (q.x + q.w).toFixed(1));
      check('14.8 the long expression yields first: it backs up the left edge, the identity stays whole on top', !!split && !!q && split.pathRect.l < q.x && split.nsRect.l >= q.x - 1 && split.ns === 'a.test', split && q && 'identity left ' + split.nsRect.l.toFixed(1) + ' expression left ' + split.pathRect.l.toFixed(1) + ' QR left ' + q.x.toFixed(1));
      check('14.6 the QR does not move (centre drift <= 0.05px) when the identity goes up', !!q && Math.abs(q.cx - before.cx) <= 0.05 && Math.abs(q.cy - before.cy) <= 0.05, before && q && 'dx ' + (q.cx - before.cx).toFixed(3) + ' dy ' + (q.cy - before.cy).toFixed(3));

      // a short /path: the identity stays whole on its own run and /netget leads the expression, never the identity
      await apply('me://a.test/netget');
      const short = await perimeter();
      check('14.7 me://a.test/netget: identity stays whole and primary, /netget opens the secondary expression', !!short && short.ns === 'a.test' && /^\/netget/.test(short.path || '') && short.nsFill !== short.pathFill && (short.mode === 'compact' || short.paths.join() === 'identity,expression'), JSON.stringify(short && { mode: short.mode, ns: short.ns, path: short.path && short.path.slice(0, 14) }));
      await context.close();
    }

    {
      // a long identity: it turns the top-right corner and runs down the right edge, whole; the expression takes the rest
      const ns = 'jabellae.cleaker-namespace.test';
      const j = fakeMonad({ origin: 'http://j.test', namespace: ns });
      const { context, page } = await open(browser, harness, [j], { ns, transport: 'http://j.test' });
      await page.waitForTimeout(800);
      const got = await page.evaluate(() => {
        const text = [...document.querySelectorAll('svg text[data-perimeter-mode]')].find((t) => /\S/.test(t.textContent || ''));
        const qr = document.querySelector('[data-gui-node-id$=".qr.code"]')?.getBoundingClientRect();
        if (!text || !qr) return null;
        const ctm = text.getScreenCTM();
        const box = (b) => { const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(ctm)); const xs = pts.map((v) => v.x), ys = pts.map((v) => v.y); return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; };
        const runs = [...text.querySelectorAll('textPath')].map((tp) => { const out = []; for (let i = 0; i < tp.getNumberOfChars(); i += 1) { try { out.push(box(tp.getExtentOfChar(i))); } catch { /* not laid out */ } } return out; });
        const hit = (a, b) => a.l + 1 < b.r && b.l + 1 < a.r && a.t + 1 < b.b && b.t + 1 < a.b;
        const [idc = [], exc = []] = runs;
        let clash = 0; for (const a of idc) for (const b of exc) if (hit(a, b)) clash += 1;
        const nsEl = text.querySelector('tspan[data-gui-part="namespace"]');
        const last = idc[idc.length - 1];
        return { mode: text.getAttribute('data-perimeter-mode'), ns: nsEl && nsEl.textContent, clash, lastRight: last && last.l, lastTop: last && last.t, qrRight: qr.right, qrTop: qr.top, exChars: exc.length };
      });
      check('14.9 a long namespace is never cut: whole, wrapping round the top-right corner down the right edge', !!got && got.mode === 'split' && got.ns === ns && got.lastRight >= got.qrRight - 1 && got.lastTop > got.qrTop, JSON.stringify(got));
      check('14.10 ...and the two runs never touch (expression yields, no glyph overlap)', !!got && got.clash === 0 && got.exChars > 0, got && 'overlapping glyph pairs: ' + got.clash);
      await context.close();
    }

    // ── 17. GRO-43: the children tree beside the leaf, the leaf's content as cards, the stage restored ─────────────
    {
      const SHOTS = (process.env.HOME || '.') + '/gro43-shots';
      const FOCUS = '[data-gui-focus-node]';
      const TREE = '[data-gui-component="ChildrenTree"]';
      const rectOf = (page, sel) => page.evaluate((s) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), visible: getComputedStyle(e).display !== 'none' && r.width > 0 };
      }, sel);
      const stageOf = (page) => page.evaluate(() => document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]')?.getAttribute('data-shell-stage') || null);
      const treeInfo = (page) => page.evaluate((t) => {
        const n = document.querySelector(t);
        return n ? { side: n.getAttribute('data-children-side'), entries: [...n.querySelectorAll('button[data-gui-node-id]')].map((b) => b.getAttribute('data-gui-node-id').replace('GUI.window.layout.children.', '')), lit: [...n.querySelectorAll('[data-hover-synced="true"]')].map((b) => b.getAttribute('data-gui-node-id')) } : null;
      }, TREE);
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a], { viewport: { width: 1280, height: 800 } });
      await signIn(page, 'ana', 'secret-a');
      await until(page, (t) => !!document.querySelector(t), TREE, 4000);
      await page.waitForTimeout(500);
      const t1 = await treeInfo(page), f1 = await rectOf(page, FOCUS), r1 = await rectOf(page, TREE);
      check('17.1 1280, QR top-left: the tree opens (railview) and the children tree sits on the right, outside the focus box (368-912), names only',
        (await stageOf(page)) === 'railview' && !!t1 && t1.side === 'right' && JSON.stringify(t1.entries) === '["keychain","wallet","profile","contacts","chains"]'
        && !!f1 && f1.left === 368 && f1.right === 912 && !!r1 && r1.visible && r1.left >= f1.right, JSON.stringify({ t1, f1, r1 }));
      await page.screenshot({ path: SHOTS + '/root-1280-qr-left.png' });
      await page.locator('[data-gui-node-id="GUI.window.layout.children.wallet"]').hover();
      await page.waitForTimeout(350);
      const lit = await page.evaluate(() => [...document.querySelectorAll('[data-identity-children] [data-hover-synced="true"]')].map((e) => e.getAttribute('data-gui-node-id')));
      const f2 = await rectOf(page, FOCUS);
      check('17.2 hovering Wallet in the children tree lights the Wallet child node in the content; the focus box does not move',
        JSON.stringify(lit) === '["GUI.window.layout.bars.left.wallet"]' && !!f2 && f2.left === f1.left && f2.right === f1.right, JSON.stringify({ lit, f2 }));
      await page.locator('[data-identity-children] [data-gui-node-id="GUI.window.layout.bars.left.profile"]').hover();
      await page.waitForTimeout(350);
      const t3 = await treeInfo(page);
      check('17.3 hovering Profile in the content lights its entry in the children tree', !!t3 && JSON.stringify(t3.lit) === '["GUI.window.layout.children.profile"]', JSON.stringify(t3 && t3.lit));
      await page.mouse.move(640, 790);
      await page.setViewportSize({ width: 1000, height: 800 });
      await page.waitForTimeout(400);
      const f4 = await rectOf(page, FOCUS), r4 = await rectOf(page, TREE);
      check('17.4 1000: the children tree still fits beside the focus box, never over it', !!r4 && r4.visible && !!f4 && r4.left >= f4.right, JSON.stringify({ f4, r4 }));
      await page.screenshot({ path: SHOTS + '/root-1000-qr-left.png' });
      await page.setViewportSize({ width: 900, height: 800 });
      await page.waitForTimeout(300);
      const r5 = await rectOf(page, TREE);
      check('17.5 900: no room beside the focus box, the children tree is hidden (the children stay in GUI.Address ▾)', !!r5 && !r5.visible, JSON.stringify(r5));
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(300);
      // GRO-53: the keychain is the rail's tree: its branches (Keys, Wallet) as panes, and the focus box takes the whole width
      await page.locator('[data-gui-node-id="GUI.window.layout.children.keychain"]').click().catch(() => {});
      await until(page, () => window.location.pathname === '/keychain', null, 3000);
      await until(page, () => !!document.querySelector('[data-branch="keys"]'), null, 6000);
      await page.waitForTimeout(400);
      const kc = await page.evaluate((t) => {
        const tree = document.querySelector(t);
        const r = tree ? tree.getBoundingClientRect() : null;
        return {
          path: window.location.pathname,
          branches: document.querySelector('[data-branches]')?.getAttribute('data-branches') ?? null,
          panes: [...document.querySelectorAll('[data-branch]')].map((e) => e.getAttribute('data-branch')),
          menus: [...document.querySelectorAll('[data-level-menu]')].map((e) => e.getAttribute('data-level-menu')),
          treeVisible: !!r && r.width > 0 && r.height > 0,
        };
      }, TREE);
      check('17.6 /keychain: the leaf is the rail\'s tree: the Keys branch opens as a pane with its level menu under the address',
        kc.path === '/keychain' && !!kc.branches && kc.panes.includes('keys') && kc.menus.includes('keys'), JSON.stringify(kc));
      await page.screenshot({ path: SHOTS + '/keychain-1280-qr-left.png' });
      check('17.7 the branch view takes the whole focus width: the children tree steps aside (no tree over the panes)',
        !kc.treeVisible, JSON.stringify(kc));
      await page.screenshot({ path: SHOTS + '/keychain-1280-hover-focus.png' });
      await page.mouse.move(640, 790);
      // a stage left collapsed is restored collapsed at the next sign-in (the identity's own .GUI state)
      await page.evaluate(() => { window.history.pushState({}, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); });
      await page.waitForTimeout(400);
      if ((await stageOf(page)) === 'railview') await page.keyboard.press('Escape');
      await page.waitForTimeout(1200);
      const folded = await stageOf(page);
      const cached = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('this.gui:state:')).map((k) => JSON.parse(localStorage.getItem(k) || 'null')?.shell?.stage));
      check('17.8 the stage the identity leaves (collapsed) is kept in its own .GUI state, cached under the identity (the next sign-in starts from it)', folded === 'collapsed' && JSON.stringify(cached) === '["collapsed"]', JSON.stringify({ folded, cached }));
      await context.close();
    }
    // ── 17b. QR in a right corner: the children tree mirrors to the left ──────────────────────────────────────────
    {
      const SHOTS = (process.env.HOME || '.') + '/gro43-shots';
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await context.addInitScript(() => { try { localStorage.setItem('GUI.window.layout.qr.position', 'top-right'); localStorage.setItem('cleaker:corner', 'top-right'); } catch { /* storage off */ } });
      await routeMonads(context, [a]);
      const page = await context.newPage();
      await page.goto(harness.origin + '/links.html?ns=a.test&transport=' + encodeURIComponent('http://a.test'));
      await openSignIn(page);
      await until(page, () => !!document.querySelector('input[type=password]'), null, 6000);
      await signIn(page, 'ana', 'secret-a');
      await until(page, () => !!document.querySelector('[data-gui-component="ChildrenTree"]'), null, 4000);
      await page.waitForTimeout(500);
      const m = await page.evaluate(() => {
        const t = document.querySelector('[data-gui-component="ChildrenTree"]');
        const f = document.querySelector('[data-gui-focus-node]');
        const rt = t && t.getBoundingClientRect(), rf = f && f.getBoundingClientRect();
        return { side: t && t.getAttribute('data-children-side'), corner: document.querySelector('[data-gui-tree-corner]')?.getAttribute('data-gui-tree-corner'), tRight: rt && Math.round(rt.right), fLeft: rf && Math.round(rf.left), fRight: rf && Math.round(rf.right) };
      });
      check('17.9 QR top-right: the children tree mirrors to the left margin, outside the focus box, which stays at 368-912', m.side === 'left' && /right/.test(m.corner || '') && m.tRight <= m.fLeft && m.fLeft === 368 && m.fRight === 912, JSON.stringify(m));
      await page.screenshot({ path: SHOTS + '/root-1280-qr-right.png' });
      await page.setViewportSize({ width: 1000, height: 800 });
      await page.waitForTimeout(400);
      await page.screenshot({ path: SHOTS + '/root-1000-qr-right.png' });
      await context.close();
    }

    // ── 15. Signed in on the namespace's own page the shell unfolds: QR as brand, entries in the left bar, no 2nd card (GRO-33) ───
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const { context, page } = await open(browser, harness, [a], { viewport: { width: 1280, height: 800 } });
      await signIn(page, 'ana', 'secret-a');
      const inA = await signedInAs(page);
      check('15.0 A is signed in (setup)', inA);
      const shell = await page.evaluate(() => {
        const q = (s) => document.querySelector(s);
        return {
          card: !!q('[data-gui-node-id="GUI.window.layout.content.landing"] [data-me-login]'),
          qrOnPage: !!q('[data-gui-node-id="GUI.window.layout.content.landing.qr"]'),
          node: (q('[data-gui-node-id="GUI.window.layout.content.landing.node.namespace"]') || {}).textContent || '',
          docked: !!q('[data-gui-node-id="GUI.window.layout.bars.left.identity"] [data-gui-node-id="GUI.window.layout.bars.top.position"]'),
          // GRO-37: collapsed, GUI.Address is the docked QR's railview strip (it unfolds beside the QR)
          address: ((q('[data-qr-capsule-address]') || q('header') || {}).textContent || '').replace(/\s+/g, ' '),
          rail: ['keys', 'wallet', 'profile', 'contacts'].filter((k) => !!q('[data-gui-node-id="GUI.window.layout.bars.left.' + k + '"]')),
          rowOnPage: !!q('[data-gui-node-id="GUI.window.layout.content.landing"] [data-identity-actions]'),
        };
      });
      check('15.1 no QR.me card on the page: the QR is the bar\'s brand', inA && !shell.card && !shell.qrOnPage && shell.docked, JSON.stringify(shell));
      // GRO-42 (t180u): Keys, Wallet, Profile, Contacts are the identity root's children: drawn in the focus centre
      check('15.3 Keys, Wallet, Profile, Contacts are the identity root\'s children in the focus centre, not the left bar\'s', inA && shell.rail.length === 4 && shell.rowOnPage, shell.rail.join(',') || 'none on the page');
      check('15.4 the page is the identity node', inA && shell.node === 'ana.a.test', shell.node);

      // GRO-43: signed in, the tree starts open (railview, its entries displayed); folded here so the GRO-35 checks below
      // start from the QR alone, as they did
      const startStage = await page.evaluate(() => document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]')?.getAttribute('data-shell-stage') || null);
      check('15.4b signed in, the shell starts open as railview', startStage === 'railview', String(startStage));
      if (startStage === 'railview') {
        await page.keyboard.press('Escape');
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') !== 'open', null, 2000);
      }

      // GRO-35: the docked QR deploys its icons in the Theme launcher's capsule, along the sides open from its corner.
      const CAP = '[data-qr-capsule]';
      const trigger = page.locator('[data-gui-node-id="GUI.window.layout.bars.left.identity"]').first();
      const capsule = () => page.evaluate((sel) => {
        const root = document.querySelector(sel);
        if (!root) return null;
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
        const qr = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
        const addr = document.querySelector('header [data-gui-component="namespace"]');
        const tracks = Array.from(root.querySelectorAll('[data-qr-capsule-track]')).map((t) => ({
          side: t.getAttribute('data-qr-capsule-track'),
          // GRO-40: the track box carries a transparent halo (room for the zoom-focus); the capsule is its icons
          rect: (() => { const rs = Array.from(t.querySelectorAll('[data-qr-capsule-item]')).map((b) => b.getBoundingClientRect()); return { left: Math.round(Math.min(...rs.map((r) => r.left))), top: Math.round(Math.min(...rs.map((r) => r.top))), right: Math.round(Math.max(...rs.map((r) => r.right))), bottom: Math.round(Math.max(...rs.map((r) => r.bottom))) }; })(),
          items: Array.from(t.querySelectorAll('[data-qr-capsule-item]')).map((b) => b.getAttribute('data-qr-capsule-item')),
          nodeId: t.getAttribute('data-gui-node-id'),
          radius: getComputedStyle(t).borderRadius,
          bare: (() => { const cs = getComputedStyle(t); return cs.backgroundColor === 'rgba(0, 0, 0, 0)' && cs.borderTopWidth === '0px' && cs.boxShadow === 'none' && (cs.backdropFilter || 'none') === 'none'; })(),
          disc: Array.from(t.querySelectorAll('[data-qr-capsule-item]')).every((b) => { const cs = getComputedStyle(b); return cs.borderRadius === '999px' && cs.backgroundColor !== 'rgba(0, 0, 0, 0)'; }),
        }));
        return {
          state: root.getAttribute('data-qr-capsule'),
          corner: root.getAttribute('data-qr-capsule-corner'),
          merged: root.getAttribute('data-qr-capsule-merged'),
          expanded: qr && qr.getAttribute('aria-expanded'),
          qr: qr ? rect(qr) : null,
          addr: addr ? rect(addr) : null,
          vw: innerWidth, vh: innerHeight,
          tracks,
          unnamed: Array.from(root.querySelectorAll('[data-qr-capsule-item]')).filter((b) => !b.getAttribute('data-gui-node-id')).length,
        };
      }, CAP);
      const touch = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const inside = (c) => c.tracks.every((t) => t.rect.left >= 0 && t.rect.top >= 0 && t.rect.right <= c.vw && t.rect.bottom <= c.vh);
      await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.waitForTimeout(450);
      const c1 = await capsule();
      const allItems = c1 ? c1.tracks.flatMap((t) => t.items) : [];
      // GRO-42 (t180u): at the identity root the capsule carries only the starting icons (Search, Expand, Settings, .me, Sign out)
      check('15.5 pressing the docked QR deploys its capsule: at the root Search first, then Expand, Settings, .me, Sign out, each once (the four children are in the centre)', !!c1 && c1.state === 'open' && c1.expanded === 'true' && allItems[0] === 'search'
        && ['search', 'expand', 'settings', 'card', 'signout'].every((k) => allItems.filter((x) => x === k).length === 1) && !['keys', 'wallet', 'profile', 'contacts', 'back'].some((k) => allItems.includes(k)), JSON.stringify(c1 && c1.tracks.map((t) => [t.side, t.items])));
      const strip = await page.evaluate(() => {
        const el = document.querySelector('[data-qr-capsule-address]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { side: el.getAttribute('data-qr-capsule-address'), text: (el.textContent || '').replace(/\s+/g, ' '), nodeId: el.getAttribute('data-gui-node-id'), uri: !!el.querySelector('[data-gui-node-id="GUI.window.layout.marks.identity.capsule.address.uri"]'), rect: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) } };
      });
      check('15.2 railview: GUI.Address (the me:// URI) unfolds to the right of the QR, inside the viewport, beside the capsule', !!strip && !!c1 && strip.side === 'right' && /ana\.a\.test/.test(strip.text) && strip.rect.left >= c1.qr.right && strip.rect.right <= c1.vw && strip.uri
        && c1.tracks.every((t) => !touch(t.rect, strip.rect)) && strip.nodeId === 'GUI.window.layout.marks.identity.capsule.address', JSON.stringify(strip));
      // GRO-41: inside .GUI (Case 1) the address strip is bare typography beside the QR: no pill, contour, shadow or blur
      const stripSurface = await page.evaluate(() => {
        const el = document.querySelector('[data-qr-capsule-address]');
        if (!el) return null;
        const cs = getComputedStyle(el);
        return { surface: el.getAttribute('data-qr-capsule-surface'), bg: cs.backgroundColor, border: cs.borderTopWidth, shadow: cs.boxShadow, blur: cs.backdropFilter || 'none' };
      });
      check('15.2b railview inside .GUI: GUI.Address has no pill (transparent, no border, no shadow, no backdrop blur), data-qr-capsule-surface="bare"', !!stripSurface && stripSurface.surface === 'bare'
        && stripSurface.bg === 'rgba(0, 0, 0, 0)' && stripSurface.border === '0px' && stripSurface.shadow === 'none' && stripSurface.blur === 'none', JSON.stringify(stripSurface));
      const down = c1 && c1.tracks.find((t) => t.side === 'down');
      check('15.6 top-left: the entries deploy down from the QR as bare icons (no box), inside the viewport, never over GUI.Address', !!c1 && c1.corner === 'top-left' && !!down && down.rect.top >= c1.qr.bottom && inside(c1)
        && c1.tracks.every((t) => !touch(t.rect, c1.addr)) && down.bare === true && down.disc === true && c1.unnamed === 0 && c1.tracks.every((t) => /^GUI\.window\.layout\.marks\.identity\.capsule\./.test(t.nodeId)), JSON.stringify(c1));
      await page.keyboard.press('Escape');
      const folded = await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'closed', null, 2000);
      check('15.7 Escape folds the capsule back into the QR', folded);
      // GRO-39: on /.me (the signed-in landing) GUI.Address's ▾ is the level the capsule carries: Keys, Wallet, Profile, Contacts
      {
        await trigger.click().catch(() => {});
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
        await page.waitForTimeout(450);
        await page.locator('[data-qr-capsule-address] [data-address-level=".me"]').first().click().catch(() => {});
        await until(page, () => !!document.querySelector('[data-address-level-menu=".me"] [data-address-level-item]'), null, 3000);
        const me = await page.evaluate(() => ({
          menu: [...document.querySelectorAll('[data-address-level-menu=".me"] [data-address-level-item]')].map((e) => e.getAttribute('data-address-level-item')),
          capsule: [...document.querySelectorAll('[data-qr-capsule] [data-qr-capsule-item][data-gui-component="link"]')].map((e) => e.getAttribute('aria-label')),
        }));
        check('16.0 /.me: GUI.Address has a ▾ on .me listing the root\'s children (Keys, Wallet, Profile, Contacts, Chains); the root capsule lists none of them', JSON.stringify(me.menu) === JSON.stringify(['Keys', 'Wallet', 'Profile', 'Contacts', 'Chains']) && JSON.stringify(me.capsule) === '[]', JSON.stringify(me));
        await page.locator('[data-address-level-menu=".me"] [data-address-level-item="Keys"]').hover();
        await page.waitForTimeout(350);
        const hs = await page.evaluate(() => [...document.querySelectorAll('[data-identity-children] [data-hover-synced="true"]')].map((e) => e.getAttribute('data-gui-node-id')));
        check('16.0b /.me: hovering "Keys" in the ▾ lights the Keys child node in the centre', JSON.stringify(hs) === '["GUI.window.layout.bars.left.keys"]', JSON.stringify(hs));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
        await page.keyboard.press('Escape');
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'closed', null, 2000);
      }

      await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      // GRO-42 (t180u): Wallet is a child node in the centre at the root
      await page.locator('[data-identity-children] [data-gui-node-id="GUI.window.layout.bars.left.wallet"]').click().catch(() => {});
      const routed = await until(page, () => location.pathname === '/wallet' && !!document.querySelector('[data-gui-node-id="GUI.window.layout.content.wallet"]'), null, 3000);
      const walletText = routed ? (await page.evaluate(() => ((document.querySelector('[data-qr-capsule-address]') || document.querySelector('header') || {}).textContent || '').replace(/\s+/g, ' '))) : await page.evaluate(() => location.pathname + ' ' + document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') + ' ' + [...document.querySelectorAll('[data-qr-capsule-item]')].map((b) => b.getAttribute('data-qr-capsule-item')).join(','));
      const foldedOnRoute = await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'));

      check('15.8 a capsule entry opens its page, GUI.Address follows, and the tree STAYS open (sticky stage)', routed && /wallet/.test(walletText) && foldedOnRoute === 'open', walletText || 'route did not follow the entry');

      // GRO-39 (Address-Design.md §11): on /wallet the docked QR's capsule and GUI.Address's ▾ on wallet are ONE level --
      // levelSiblings over the namespace's one route table: Keys, Wallet, Profile, Contacts, Wallet active in both.
      if (routed) {
        // the tree is still open (15.8): the QR would fold it
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
        await page.waitForTimeout(450);
        await page.locator('[data-qr-capsule-address] [data-address-level="wallet"]').first().click().catch(() => {});
        await until(page, () => !!document.querySelector('[data-address-level-menu="wallet"] [data-address-level-item]'), null, 3000);
        await page.waitForTimeout(300);
        const wl = await page.evaluate(() => ({
          menu: [...document.querySelectorAll('[data-address-level-menu="wallet"] [data-address-level-item]')].map((e) => [e.getAttribute('data-address-level-item'), e.getAttribute('aria-current') === 'page']),
          capsule: [...document.querySelectorAll('[data-qr-capsule] [data-qr-capsule-item][data-gui-component="link"]')].map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-current') === 'page']),
          menuIds: [...document.querySelectorAll('[data-address-level-menu="wallet"] [data-address-level-item]')].map((e) => e.getAttribute('data-gui-node-id')),
          open: document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'),
        }));
        const four = JSON.stringify([['Keys', false], ['Wallet', true], ['Profile', false], ['Contacts', false], ['Chains', false]]); // GRO-46: Chains is the 5th
        check('16.1 /wallet: GUI.Address ▾ on wallet and the QR capsule list the SAME siblings (Keys, Wallet, Profile, Contacts), Wallet active in both, every ▾ entry a .GUI node, the capsule still open',
          JSON.stringify(wl.menu) === four && JSON.stringify(wl.capsule) === four && wl.menuIds.every((id) => /^GUI\.window\.layout\.marks\.identity\.capsule\.address\.path\.level\.0\./.test(id || '')) && wl.open === 'open', JSON.stringify(wl));

        // GRO-39 hover link: pointing at a ▾ entry lights the capsule icon that leads to the same place, and the reverse
        {
          await page.locator('[data-address-level-menu="wallet"] [data-address-level-item="Profile"]').hover();
          await page.waitForTimeout(350);
          const hv = await page.evaluate(() => {
            const el = document.querySelector('[data-qr-capsule-item="profile"]');
            const cs = el && getComputedStyle(el);
            return { synced: [...document.querySelectorAll('[data-qr-capsule-item][data-hover-synced="true"]')].map((e) => e.getAttribute('data-qr-capsule-item')), tf: cs && cs.transform, border: cs && cs.borderColor, plain: getComputedStyle(document.querySelector('[data-qr-capsule-item="contacts"]')).transform };
          });
          check('16.1c /wallet: hovering "Profile" in the ▾ lights ONLY the Profile icon of the capsule (data-hover-synced, accent ring, zoom-focus 1.3)', JSON.stringify(hv.synced) === '["profile"]' && /matrix\(1\.3,/.test(hv.tf || '') && !/matrix\(1\.3,/.test(hv.plain || ''), JSON.stringify(hv));
          await page.locator('[data-qr-capsule-item="contacts"]').hover();
          await page.waitForTimeout(350);
          const rv = await page.evaluate(() => ({
            rows: [...document.querySelectorAll('[data-address-level-menu="wallet"] [data-address-level-item][data-hover-synced="true"]')].map((e) => e.getAttribute('data-address-level-item')),
            icons: [...document.querySelectorAll('[data-qr-capsule-item][data-hover-synced="true"]')].map((e) => e.getAttribute('data-qr-capsule-item')),
            open: !!document.querySelector('[data-address-level-menu="wallet"]'),
          }));
          check('16.1d reverse: pointing at the Contacts icon (the ▾ still open) lights the Contacts row of the ▾', JSON.stringify(rv.rows) === '["Contacts"]' && rv.open && JSON.stringify(rv.icons) === '["contacts"]', JSON.stringify(rv));
          await page.mouse.move(700, 600);
          await page.waitForTimeout(300);
          const cleared = await page.evaluate(() => document.querySelectorAll('[data-hover-synced="true"]').length);
          check('16.1e leaving both clears the synced hover', cleared === 0, String(cleared));
        }
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
        const stillOpen = await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'));
        check('16.1b Escape in the ▾ closes the menu only, the capsule stays', stillOpen === 'open', String(stillOpen));
        await page.keyboard.press('Escape');
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'closed', null, 2000);
      }
      await page.goBack();
      await until(page, () => location.pathname === '/.me', null, 3000);
      await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="settings"]').click().catch(() => {});
      const unfoldedIn = await until(page, () => !!document.querySelector('[data-namespace-unfolded]') && document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-level') === 'gui', null, 3000);
      await page.waitForTimeout(600);
      // GRO-38 (t159u, t160u): Settings is the tree advancing ONE level from the QR. The QR stays the one anchor (on top,
      // at its corner), the capsule beside it becomes the .GUI level (← nearest the QR, Position, Themes), GUI.Address
      // reads the tree path, and the node's view keeps clear of all of it. Hopping the QR to another corner re-orients
      // the whole tree along the new corner's sides at once.
      const treeShape = () => page.evaluate(() => {
        const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
        // GRO-40: a track's box carries a transparent halo (room for the zoom-focus); the capsule is its icons
        const RI = (el) => { const rs = el ? Array.from(el.querySelectorAll('[data-qr-capsule-item]')).map((b) => b.getBoundingClientRect()) : []; return rs.length ? { left: Math.round(Math.min(...rs.map((r) => r.left))), top: Math.round(Math.min(...rs.map((r) => r.top))), right: Math.round(Math.max(...rs.map((r) => r.right))), bottom: Math.round(Math.max(...rs.map((r) => r.bottom))) } : R(el); };
        const visible = (el) => { const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 && getComputedStyle(el).visibility !== 'hidden'; };
        const qrEl = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
        const qr = R(qrEl);
        const hit = qr && document.elementFromPoint((qr.left + qr.right) / 2, (qr.top + qr.bottom) / 2);
        const cap = document.querySelector('[data-qr-capsule]');
        const track = document.querySelector('[data-qr-capsule] [data-qr-capsule-track]');
        const addr = document.querySelector('[data-qr-capsule] [data-qr-capsule-address]');
        const items = [...document.querySelectorAll('[data-qr-capsule-level="gui"] [data-qr-capsule-item]')];
        const c = (r) => [(r.left + r.right) / 2, (r.top + r.bottom) / 2];
        const d = (el) => { const a = c(R(el)); const b = c(qr); return Math.hypot(a[0] - b[0], a[1] - b[1]); };
        const view = document.querySelector('[data-namespace-unfolded] > [data-namespace-node]');
        return {
          vw: innerWidth, vh: innerHeight, qr, onTop: !!hit && !!qrEl && qrEl.contains(hit),
          corner: cap && cap.getAttribute('data-qr-capsule-corner'), level: cap && cap.getAttribute('data-qr-capsule-level'),
          side: track && track.getAttribute('data-qr-capsule-track'), track: RI(track),
          addrSide: addr && addr.getAttribute('data-qr-capsule-address'), addr: R(addr),
          addrText: ((addr && addr.textContent) || '').replace(/\s+/g, ''),
          items: items.map((b) => b.getAttribute('data-qr-capsule-item')),
          firstNearest: items.length > 0 && items.every((b) => d(items[0]) <= d(b)),
          view: R(view),
          qrs: [...document.querySelectorAll('[data-qr-value]')].filter(visible).length,
          topBar: document.querySelectorAll('[data-namespace-topbar], [data-gui-node-id="GUI.window.layout.bars.top"]').length,
          dockedSecond: document.querySelectorAll('[data-namespace-docked-qr]').length,
        };
      });
      const touchR = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const insideR = (s, r) => !!r && r.left >= 0 && r.top >= 0 && r.right <= s.vw && r.bottom <= s.vh;
      const shapeOk = (s, corner) => {
        const top = corner.startsWith('top'); const left = corner.endsWith('left');
        return s.corner === corner && s.level === 'gui' && s.onTop && s.qrs === 1 && s.topBar === 0 && s.dockedSecond === 0
          && (top ? s.qr.top < s.vh / 2 : s.qr.bottom > s.vh / 2) && (left ? s.qr.left < s.vw / 2 : s.qr.right > s.vw / 2)
          && s.side === (top ? 'down' : 'up') && s.addrSide === (left ? 'right' : 'left')
          && (top ? s.track.top >= s.qr.bottom : s.track.bottom <= s.qr.top) && (left ? s.addr.left >= s.qr.right : s.addr.right <= s.qr.left)
          && JSON.stringify(s.items) === JSON.stringify(['position', 'themes']) && s.firstNearest
          && [s.qr, s.track, s.addr, s.view].every((r) => insideR(s, r))
          && !touchR(s.qr, s.track) && !touchR(s.qr, s.addr) && !touchR(s.track, s.addr)
          && !touchR(s.view, s.qr) && !touchR(s.view, s.track) && !touchR(s.view, s.addr);
      };
      // the pointer that pressed Settings rests over the capsule: its Dock zoom would magnify an icon into the address strip
      await page.mouse.move(640, 600);
      await page.waitForTimeout(450);
      const g0 = await treeShape();
      const startCorner = g0.corner || 'top-left';
      check('15.9a Settings keeps the docked QR as the one anchor and advances its capsule to the .GUI level (← beside the QR, Position, Themes), GUI.Address on the tree path, the view clear of it all',
        unfoldedIn && shapeOk(g0, startCorner) && /\.gui\/position$/.test(g0.addrText), JSON.stringify(g0));
      // t160u: the QR hops corner to corner from QR.Position and the tree re-orients with it, the view never covering it
      const hops = ['top-left', 'top-right', 'bottom-right', 'bottom-left', 'top-left'].filter((c, i, a) => c !== startCorner || i === a.length - 1);
      const hopLog = [];
      for (const at of hops) {
        if ((await treeShape()).corner === at) continue;
        await page.locator('[data-namespace-unfolded] [data-corner-choice="' + at + '"]').first().click().catch(() => {});
        await until(page, (c) => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-corner') === c, at, 3000);
        await page.waitForTimeout(1000);
        const s = await treeShape();
        hopLog.push(at + ':' + (shapeOk(s, at) ? 'ok' : JSON.stringify(s)));
      }
      check('15.9b each corner hop (→ top-right → bottom-right → bottom-left → top-left) moves the QR and re-orients the .GUI capsule and GUI.Address along its new sides, inside the viewport, zero overlap, no reload',
        hopLog.length >= 3 && hopLog.every((h) => /:ok$/.test(h)), hopLog.join(' | '));
      // ...and on a phone (390×844) every corner is honored too: the QR floats free while the tree is open
      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(600);
      const phoneLog = [];
      for (const at of ['bottom-right', 'bottom-left', 'top-right', 'top-left']) {
        await page.locator('[data-namespace-unfolded] [data-corner-choice="' + at + '"]').first().click().catch(() => {});
        await until(page, (c) => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-corner') === c, at, 3000);
        await page.waitForTimeout(1000);
        const s = await treeShape();
        phoneLog.push(at + ':' + (shapeOk(s, at) ? 'ok' : JSON.stringify(s)));
      }
      check('15.9b on 390×844 the QR hops to all four corners and the tree re-orients inside the viewport with zero overlap', phoneLog.every((h) => /:ok$/.test(h)), phoneLog.join(' | '));
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.waitForTimeout(600);
      await page.locator('[data-qr-capsule-item="themes"]').click().catch(() => {});
      const themesOpen = await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes' && !!document.querySelector('[data-cleaker-unfolded] [data-theme-settings]'), null, 3000);
      await page.locator('[data-cleaker-unfolded] [data-theme-settings]').first().click({ position: { x: 4, y: 4 } }).catch(() => {});
      await page.waitForTimeout(300);
      const gT = await treeShape();
      check('15.9c Themes is a node of the same level: .themes on the page, Themes active, GUI.Address on .gui/themes; a press in the view keeps the tree', themesOpen && gT.level === 'gui' && /\.gui\/themes$/.test(gT.addrText) && (await page.evaluate(() => document.querySelector('[data-qr-capsule-item="themes"]')?.getAttribute('aria-current'))) === 'page', JSON.stringify({ themesOpen, level: gT.level, addr: gT.addrText }));

      // GRO-39: inside .GUI the address stands on the tree path (… / .gui / themes ▾); its ▾ and the capsule are the SAME
      // level (levelSiblings at /.gui/<node>): Position, Themes, the active one marked in both. A sibling chosen in the ▾
      // walks the level (view + capsule highlight), .gui (an ancestor) climbs to the branch's first node, the root leaves.
      {
        const guiLevel = (part) => page.evaluate((p) => ({
          node: document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node'),
          parts: [...document.querySelectorAll('[data-qr-capsule-address] [data-address-part]')].map((e) => [e.getAttribute('data-address-part'), (e.querySelector('a, span') || e).textContent, !!e.querySelector('a[href]')]),
          menu: [...document.querySelectorAll('[data-address-level-menu="' + p + '"] [data-address-level-item]')].map((e) => [e.getAttribute('data-address-level-item'), e.getAttribute('aria-current') === 'page']),
          capsule: [...document.querySelectorAll('[data-qr-capsule-level="gui"] [data-qr-capsule-item]')].filter((e) => e.getAttribute('data-qr-capsule-item') !== 'back').map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-current') === 'page']),
          level: document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-level'),
        }), part);
        await page.locator('[data-qr-capsule-address] [data-address-level="themes"]').first().click().catch(() => {});
        await until(page, () => !!document.querySelector('[data-address-level-menu="themes"] [data-address-level-item]'), null, 3000);
        await page.waitForTimeout(300);
        const a = await guiLevel('themes');
        const two = (pos) => JSON.stringify([['Position', pos], ['Themes', !pos]]);
        check('16.2 /.gui/themes: GUI.Address reads ns / .gui / themes (ancestors are links), its ▾ and the QR capsule list the SAME siblings (Position, Themes), Themes active in both',
          a.node === 'themes' && a.level === 'gui' && JSON.stringify(a.menu) === two(false) && JSON.stringify(a.capsule) === two(false)
            && a.parts.length === 3 && a.parts[0][2] && a.parts[1][1] === '.gui' && a.parts[1][2] && a.parts[2][1] === 'themes' && !a.parts[2][2], JSON.stringify(a));

        {
          await page.locator('[data-address-level-menu="themes"] [data-address-level-item="Position"]').hover();
          await page.waitForTimeout(350);
          const hv = await page.evaluate(() => ({
            synced: [...document.querySelectorAll('[data-qr-capsule-item][data-hover-synced="true"]')].map((e) => e.getAttribute('data-qr-capsule-item')),
            tf: getComputedStyle(document.querySelector('[data-qr-capsule-item="position"]')).transform,
          }));
          check('16.2b /.gui/themes: hovering "Position" in the ▾ lights the Position icon of the capsule (data-hover-synced, zoom-focus 1.3)', JSON.stringify(hv.synced) === '["position"]' && /matrix\(1\.3,/.test(hv.tf || ''), JSON.stringify(hv));
          await page.locator('[data-qr-capsule-item="themes"]').hover();
          await page.waitForTimeout(350);
          const rv = await page.evaluate(() => [...document.querySelectorAll('[data-address-level-menu="themes"] [data-address-level-item][data-hover-synced="true"]')].map((e) => e.getAttribute('data-address-level-item')));
          check('16.2c reverse: pointing at the Themes icon lights the Themes row of the ▾', JSON.stringify(rv) === '["Themes"]', JSON.stringify(rv));
          await page.mouse.move(900, 600);
          await page.waitForTimeout(300);
        }
        await page.locator('[data-address-level-menu="themes"] [data-address-level-item="Position"]').click().catch(() => {});
        await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'position', null, 3000);
        await page.waitForTimeout(400);
        await page.locator('[data-qr-capsule-address] [data-address-level="position"]').first().click().catch(() => {});
        await until(page, () => !!document.querySelector('[data-address-level-menu="position"] [data-address-level-item]'), null, 3000);
        await page.waitForTimeout(300);
        const b = await guiLevel('position');
        check('16.3 choosing Position in the ▾ walks the level: the view, GUI.Address (… / .gui / position ▾) and the capsule highlight all follow, the tree stays open',
          b.node === 'position' && b.level === 'gui' && JSON.stringify(b.menu) === two(true) && JSON.stringify(b.capsule) === two(true) && b.parts[2] && b.parts[2][1] === 'position', JSON.stringify(b));
        await page.keyboard.press('Escape');
        await page.waitForTimeout(250);
        const stays = await page.evaluate(() => !!document.querySelector('[data-namespace-unfolded]'));
        check('16.3b Escape in the ▾ closes the menu only: Settings stays open', stays);
        await page.locator('[data-qr-capsule-item="themes"]').click().catch(() => {});
        await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes', null, 3000);
        await page.locator('[data-qr-capsule-address] [data-address-part="0"] a').first().click().catch(() => {});
        const climbed = await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'position' && document.querySelector('[data-qr-capsule-item="position"]')?.getAttribute('aria-current') === 'page', null, 3000);
        check('16.4 the .gui ancestor in GUI.Address climbs up to the branch (its first node, Position), the capsule following', climbed);
        await page.locator('[data-qr-capsule-address] [data-address-part="root"] a').first().click().catch(() => {});
        const left = await until(page, () => !document.querySelector('[data-namespace-unfolded]'), null, 3000);
        check('16.5 the root ancestor in GUI.Address climbs out of the .GUI tree to the namespace (no Settings view left)', left);
        // back into Settings (Themes) for the checks that follow
        await page.waitForTimeout(400);
        if (await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') !== 'open')) await trigger.click().catch(() => {});
        await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
        await page.locator('[data-qr-capsule-item="settings"]').click().catch(() => {});
        await until(page, () => !!document.querySelector('[data-namespace-unfolded]'), null, 3000);
        await page.locator('[data-qr-capsule-item="themes"]').click().catch(() => {});
        await until(page, () => document.querySelector('[data-namespace-unfolded]')?.getAttribute('data-gui-tree-node') === 'themes', null, 3000);
        await page.waitForTimeout(400);
      }
      await page.locator('[data-gui-tree-path] [data-address-part="root"]').first().click().catch(() => {});
      const unfoldedOut = await until(page, () => !document.querySelector('[data-namespace-unfolded]') && document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule-level') === 'root' && document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      check('15.9 the address root climbs one level: back to the root capsule (railview) beside the QR, the view folded', unfoldedIn && unfoldedOut, 'in: ' + unfoldedIn + ', out: ' + unfoldedOut);
      await page.keyboard.press('Escape');
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'closed', null, 2000);
      await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="card"]').click().catch(() => {});
      const menu = await until(page, () => !!document.querySelector('[data-cleaker-panel] button[aria-label="Sign out"]'), null, 3000);
      const settings = await page.evaluate(() => !!document.querySelector('[data-cleaker-panel] [aria-label*="ettings"]'));
      check('15.10 the capsule\'s .me opens the full card (Settings, Sign out) and the capsule stays folded under it', menu && settings && (await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'))) === 'closed', 'sign out: ' + menu + ', settings: ' + settings);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      // GRO-37: Search is the QR's: the capsule's 🔍 and ⌘K open the search; the card's 🔍 sits above its gear
      // sticky tree: the card's Escape left it open, so the QR would fold it
      if ((await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'))) !== 'open') await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="search"]').click().catch(() => {});
      const palette = await until(page, () => !!document.querySelector('[data-search-palette] input') && document.activeElement === document.querySelector('[data-search-palette] input'), null, 3000);
      await page.keyboard.press('Escape');
      const paletteGone = await until(page, () => !document.querySelector('[data-search-palette]'), null, 3000);
      await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
      const viaKey = await until(page, () => !!document.querySelector('[data-search-palette] input'), null, 3000);
      await page.keyboard.press('Escape');
      await until(page, () => !document.querySelector('[data-search-palette]'), null, 3000);
      check('15.12 the capsule 🔍 opens the search (focused), Escape closes it, ⌘K opens it too', palette && paletteGone && viaKey, 'capsule: ' + palette + ', closed: ' + paletteGone + ', ⌘K: ' + viaKey);
      if ((await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'))) !== 'open') await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="card"]').click().catch(() => {});
      await until(page, () => !!document.querySelector('[data-cleaker-panel] [data-cleaker-search]'), null, 3000);
      const cardSearch = await page.evaluate(() => {
        const s = document.querySelector('[data-cleaker-panel] [data-cleaker-search]');
        const g = document.querySelector('[data-cleaker-panel] [data-corner-toggle]');
        return { s: !!s, above: !!s && !!g && s.getBoundingClientRect().bottom <= g.getBoundingClientRect().top + 1, nodeId: s && s.getAttribute('data-gui-node-id') };
      });
      await page.locator('[data-cleaker-panel] [data-cleaker-search]').click().catch(() => {});
      const fromCard = await until(page, () => !!document.querySelector('[data-search-palette] input'), null, 3000);
      check('15.13 the QR.me card has 🔍 above its ⚙, a .GUI node, and it opens the search', cardSearch.s && cardSearch.above && /\.search$/.test(cardSearch.nodeId || '') && fromCard, JSON.stringify(cardSearch) + ' opened: ' + fromCard);
      await page.keyboard.press('Escape');
      await until(page, () => !document.querySelector('[data-search-palette]'), null, 3000);
      // expanded: the full shell, the labelled bar, no orphan Theme launcher and no lone 🔍 in the top bar
      // sticky tree: the card's Escape left it open, so the QR would fold it
      if ((await page.evaluate(() => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule'))) !== 'open') await trigger.click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.locator('[data-qr-capsule-item="expand"]').click().catch(() => {});
      await until(page, () => !!document.querySelector('aside.LeftSidebar'), null, 3000);
      await page.waitForTimeout(400);
      const exp = await page.evaluate(() => ({
        top: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top"]'),
        address: /ana\.a\.test/.test(((document.querySelector("header") || {}).textContent || "") + ((document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.position"]') || { getAttribute: () => '' }).getAttribute('data-position-expression') || "")),
        path: location.pathname,
        labels: ['search', 'keys', 'wallet', 'profile', 'contacts'].filter((k) => !!document.querySelector('aside.LeftSidebar [data-gui-node-id="GUI.window.layout.bars.left.' + k + '"]')),
        children: [...document.querySelectorAll('[data-identity-children] [data-gui-node-id]')].length,
        topSearch: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.top.search"]'),
        theme: !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.footer.theme"]'),
      }));
      // GRO-42 (t180u): at the root the expanded bar lists only the starting items (Search); the children are in the centre
      check('15.14 ⤢ expanded: top bar with GUI.Address, labelled bar with the starting Search (at the root no Keys/Wallet/Profile/Contacts: they are the centre\'s children), no Theme launcher, no top-bar 🔍', exp.top && exp.address && (exp.path === '/.me' || exp.path === '/' ? exp.labels.join(',') === 'search' && exp.children === 5 : exp.labels.length === 5) && !exp.topSearch && !exp.theme, JSON.stringify(exp));

      // top-right: the same capsule deploys down and to the LEFT (or, with no room beside the QR, all down).
      await context.close();
    }
    {
      const a = fakeMonad({ origin: 'http://a.test', namespace: 'a.test' });
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await routeMonads(context, [a]);
      await context.addInitScript(() => { localStorage.setItem('GUI.window.layout.qr.position', 'top-right'); localStorage.setItem('cleaker:corner', 'top-right'); });
      const page = await context.newPage();
      page.on('pageerror', () => {});
      await page.goto(harness.origin + '/links.html?ns=a.test&transport=' + encodeURIComponent('http://a.test'));
      await openSignIn(page);
      await until(page, () => !!document.querySelector('input[type=password]'), null, 6000);
      await signIn(page, 'ana', 'secret-a');
      await signedInAs(page);
      const capsule = () => page.evaluate(() => {
        const root = document.querySelector('[data-qr-capsule]');
        if (!root) return null;
        const rect = (el) => { const r = el.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
        const qr = document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]');
        const addr = document.querySelector('header [data-gui-component="namespace"]');
        return {
          corner: root.getAttribute('data-qr-capsule-corner'), merged: root.getAttribute('data-qr-capsule-merged'),
          qr: qr ? rect(qr) : null, addr: addr ? rect(addr) : null, vw: innerWidth, vh: innerHeight,
          tracks: Array.from(root.querySelectorAll('[data-qr-capsule-track]')).map((t) => ({ side: t.getAttribute('data-qr-capsule-track'), rect: (() => { const rs = Array.from(t.querySelectorAll('[data-qr-capsule-item]')).map((b) => b.getBoundingClientRect()); return { left: Math.round(Math.min(...rs.map((r) => r.left))), top: Math.round(Math.min(...rs.map((r) => r.top))), right: Math.round(Math.max(...rs.map((r) => r.right))), bottom: Math.round(Math.max(...rs.map((r) => r.bottom))) }; })(), items: Array.from(t.querySelectorAll('[data-qr-capsule-item]')).map((b) => b.getAttribute('data-qr-capsule-item')) })),
        };
      });
      const touch = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      const inside = (c) => c.tracks.every((t) => t.rect.left >= 0 && t.rect.top >= 0 && t.rect.right <= c.vw && t.rect.bottom <= c.vh);
      await until(page, () => !!document.querySelector('[data-gui-node-id="GUI.window.layout.bars.left.identity"]'), null, 4000);
      await page.locator('[data-gui-node-id="GUI.window.layout.bars.left.identity"]').first().click().catch(() => {});
      await until(page, () => document.querySelector('[data-qr-capsule]')?.getAttribute('data-qr-capsule') === 'open', null, 3000);
      await page.waitForTimeout(450);
      const c2 = await capsule();
      const strip2 = await page.evaluate(() => { const el = document.querySelector('[data-qr-capsule-address]'); if (!el) return null; const r = el.getBoundingClientRect(); return { side: el.getAttribute('data-qr-capsule-address'), left: Math.round(r.left), right: Math.round(r.right) }; });
      check('15.11b top-right: GUI.Address unfolds to the LEFT of the QR, inside the viewport', !!strip2 && !!c2 && strip2.side === 'left' && strip2.right <= c2.qr.left && strip2.left >= 0, JSON.stringify(strip2));
      const left = c2 && c2.tracks.find((t) => t.side === 'left');
      const down2 = c2 && c2.tracks.find((t) => t.side === 'down');
      check('15.11 top-right: the capsule deploys down from the QR, inside the viewport, never over GUI.Address', !!c2 && c2.corner === 'top-right' && !!down2 && down2.rect.top >= c2.qr.bottom
        && (c2.merged === 'true' || (!!left && left.rect.right <= c2.qr.left)) && inside(c2) && c2.tracks.every((t) => !touch(t.rect, c2.addr)), JSON.stringify(c2));
      await context.close();
    }

  } finally {
    await browser.close();
    harness.stop();
  }
}

main().then(() => {
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length}`);
  process.exit(failed ? 1 : 0);
}).catch((e) => { console.error('HARNESS ERROR', e); process.exit(2); });
