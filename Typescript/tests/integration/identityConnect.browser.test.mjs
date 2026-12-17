// The bare landing's QR.me in namespace mode (Namespace / Cleaker `identityConnect`, src/react/session/identityConnect.ts),
// in a real browser, at a demo door (demo/identityConnect.main.tsx: no monad, no agent). Proven:
//   * no Secret, no Claim, no Recover on the card; the page signs nothing in
//   * the first press on the QR only opens the .me field; nothing is connected yet
//   * typing names the identity under the root the card shows (onNamespaceChange: suign -> suign.namespace)
//   * Enter, or the field's arrow, hands exactly that identity to onConnect INSIDE the gesture (user activation: the
//     agent's window would open), once
//   * the standing under the QR: the progress, then the signed line and the role, or the error as an alert; its next
//     step is its own click (again inside a gesture)
//   * without identityConnect the landing is unchanged (Secret after the username, Claim / Recover offered)
//
//   node tests/integration/identityConnect.browser.test.mjs          (from Typescript/)
import { spawn } from 'node:child_process';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const FORBIDDEN = new Set([80, 443, 3000, 5320, 7400, 8161]);
const LANDING = 'GUI.window.layout.content.home';

const freePort = () => new Promise((resolve, reject) => {
  const s = net.createServer();
  s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  s.on('error', reject);
});
async function safePort() {
  for (let i = 0; i < 8; i += 1) { const port = await freePort(); if (!FORBIDDEN.has(port)) return port; }
  throw new Error('could not get a disposable port');
}
async function startHarness() {
  const port = await safePort();
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], {
    cwd: root, env: { ...process.env, DEMO: 'true', BROWSER: 'none' }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stop = () => { try { child.kill('SIGTERM'); } catch { /* gone */ } };
  process.on('exit', stop);
  const origin = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 150; i += 1) {
    try { const r = await fetch(`${origin}/identityConnect.html`); if (r.ok) return { origin, stop }; } catch { /* not up */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  stop();
  throw new Error('identityConnect harness did not come up');
}

let failed = 0;
let passed = 0;
const check = (name, ok, detail = '') => {
  if (!ok) failed += 1; else passed += 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const events = (page) => page.evaluate(() => window.__identityConnect.slice());
const sel = (suffix) => `[data-gui-node-id="${LANDING}${suffix}"]`;
const visible = async (page, selector) => page.locator(selector).first().isVisible().catch(() => false);

async function open(page, origin, query = '') {
  await page.goto(`${origin}/identityConnect.html${query}`, { waitUntil: 'networkidle' });
  await page.waitForSelector(sel('.qr'), { timeout: 20000 });
}

async function main() {
  const harness = await startHarness();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  try {
    // 1. namespace mode
    await open(page, harness.origin);
    check('1.1 the landing shows the QR.me', await visible(page, sel('.qr')));
    check('1.2 no Secret on the card', await page.locator('input[aria-label="Secret"]').count() === 0);
    check('1.3 no Claim / Recover on the card', await page.locator(sel('.register')).count() === 0 && await page.locator(sel('.recover')).count() === 0);

    await page.locator(sel('.qr')).click();
    await page.waitForSelector('input[aria-label="Username"]', { state: 'visible', timeout: 10000 });
    let ev = await events(page);
    check('1.4 the first press opens the .me field and connects nothing', ev.filter((e) => e.kind === 'connect').length === 0, JSON.stringify(ev));
    check('1.4b the page address alone (before the door answered) was never offered as the root', ev.every((e) => e.context?.root !== new URL(harness.origin).hostname), JSON.stringify(ev));
    check('1.4c with the field open, still no Claim / Recover', await page.locator(sel('.register')).count() === 0 && await page.locator(sel('.recover')).count() === 0);

    await page.locator('input[aria-label="Username"]').fill('suign');
    await page.waitForTimeout(150);
    ev = await events(page);
    const lastChange = ev.filter((e) => e.kind === 'change').pop();
    check('1.5 typing names the identity under the card\'s root (onNamespaceChange)',
      lastChange?.context?.identity === 'suign' && lastChange?.context?.namespace === 'suign.' + lastChange?.context?.root && Boolean(lastChange?.context?.root),
      JSON.stringify(lastChange));

    await page.locator('input[aria-label="Username"]').press('Enter');
    await page.waitForTimeout(50);
    ev = await events(page);
    const connects = ev.filter((e) => e.kind === 'connect');
    check('1.6 Enter hands exactly that identity to onConnect, once', connects.length === 1 && connects[0].context.namespace === lastChange?.context?.namespace, JSON.stringify(connects));
    check('1.7 ... inside the gesture (user activation: the agent window may open)', connects[0]?.userActivation === true);
    check('1.8 still no Secret after connecting', await page.locator('input[aria-label="Secret"]').count() === 0);
    check('1.9 the standing shows the step in progress', await visible(page, sel('.standing.progress')));

    await page.waitForSelector(sel('.standing.action'), { timeout: 5000 });
    const line = await page.locator(sel('.standing.line')).innerText();
    const text = await page.locator(sel('.standing.text')).innerText();
    check('1.10 the standing line: <identity.root> @ <door>', line === lastChange?.context?.namespace + ' @ ' + new URL(harness.origin).host, line);
    check('1.11 ... and what it is here', text === 'owner of this gateway', text);
    await page.locator(sel('.standing.action')).click();
    ev = await events(page);
    const action = ev.filter((e) => e.kind === 'action');
    check('1.12 the next step is its own click, inside a gesture', action.length === 1 && action[0].userActivation === true, JSON.stringify(action));

    // 2. the error, through the field's arrow
    await open(page, harness.origin);
    await page.locator(sel('.qr')).click();
    await page.locator('input[aria-label="Username"]').fill('bad');
    await page.locator(sel('.username.next')).click();
    ev = await events(page);
    const c2 = ev.filter((e) => e.kind === 'connect');
    check('2.1 the arrow connects too (inside the gesture)', c2.length === 1 && c2[0].context.identity === 'bad' && c2[0].userActivation === true, JSON.stringify(c2));
    await page.waitForSelector(sel('.standing.error'), { timeout: 5000 });
    const alert = page.locator(sel('.standing.error'));
    check('2.2 the error is one sentence, as an alert', (await alert.getAttribute('role')) === 'alert' && /different \.me/.test(await alert.innerText()));
    check('2.3 no role is claimed beside an error', await page.locator(sel('.standing.text')).count() === 0);

    // 3. without identityConnect: unchanged
    await open(page, harness.origin, '?mode=off');
    await page.locator(sel('.qr')).click();
    await page.waitForSelector('input[aria-label="Username"]', { state: 'visible', timeout: 10000 });
    check('3.1 off: with the field open, Claim / Recover are offered', await page.locator(sel('.register')).count() === 1 && await page.locator(sel('.recover')).count() === 1);
    await page.locator('input[aria-label="Username"]').fill('suign');
    await page.locator('input[aria-label="Username"]').press('Enter');
    await page.waitForSelector('input[aria-label="Secret"]', { state: 'visible', timeout: 5000 }).catch(() => {});
    check('3.2 off: Enter goes on to the Secret, as before', await visible(page, 'input[aria-label="Secret"]'));
    ev = await events(page);
    check('3.3 off: nothing was handed to a connect', ev.length === 0, JSON.stringify(ev));
    check('3.4 off: no standing drawn', await page.locator(sel('.standing')).count() === 0);

    check('9.1 no page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
  } finally {
    await browser.close();
    harness.stop();
  }
  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
