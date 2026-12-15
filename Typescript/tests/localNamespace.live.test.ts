// GRO-45: one local namespace, end to end, against a DISPOSABLE monad behind the local preview. Not part of test:runtime.
//
//   (disposable monad, from a temp copy of modules/monad/Typescript with this.me >= 5.1.0 -- see the preview README in
//    .grok-tmp/cleaker-landing/preview-server.mjs; MONAD_SELF_TAGS lets the monad answer its root for 127.0.0.1/localhost)
//   MONAD_SELF_IDENTITY=<root> MONAD_SELF_TAGS=localhost,127.0.0.1 tsx tests/port-namespace/monad-disposable.mts 18345 <root> <seed> .
//   PORT=8792 VITE_PORT=8791 MONAD=http://127.0.0.1:18345 node preview-server.mjs
//   LOCALNS_PREVIEW=http://127.0.0.1:8792 LOCALNS_ROOT=<root> [LOCALNS_SHOTS=~/gro45-shots] npx tsx tests/localNamespace.live.test.ts
//
// What it pins: with no ?ns and no transport, the page names the namespace its own monad ANSWERS; the QR is green from the
// monad's own checks (the bare monad has no /nrp); a person signs in with a username and lands in <username>.<root>; the
// drawn address is that one namespace (no "@ surface"); and an old link with ?ns=cleaker.me does not move the page off it.
import { chromium } from 'playwright';
import { createCleakerSession } from '../src/core/session/createCleakerSession';

const PREVIEW = process.env.LOCALNS_PREVIEW, ROOT = process.env.LOCALNS_ROOT, SHOTS = process.env.LOCALNS_SHOTS || '';
if (!PREVIEW || !ROOT) { console.log('localNamespace.live: skipped (set LOCALNS_PREVIEW, LOCALNS_ROOT; see the header)'); process.exit(0); }
let failed = 0;
const check = (n: string, ok: boolean, detail = '') => { if (!ok) failed += 1; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (detail ? '  — ' + detail : '')); };
const tag = Math.random().toString(36).slice(2, 7);
const username = 'loc' + tag, password = 'pw-' + tag + '-local';
const full = username + '.' + ROOT;

// The identity exists in the local monad (claimed as any app would, through the same door the page uses).
const s = createCleakerSession({ username, password, namespace: ROOT, transportOrigin: PREVIEW } as any) as any;
let claimed = true;
try { await s.claimAndOpen(full); } catch (e: any) { claimed = false; console.log(String(e?.message || e)); }
check('0. ' + full + ' claimed in the local monad', claimed);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const state = () => page.evaluate(() => ({
  text: document.body.innerText.replace(/\s+/g, ' '),
  status: [...document.querySelectorAll('[data-gui-node-id$="qr.status"]')].map((e) => e.getAttribute('aria-label')),
}));
const posts: string[] = [];
page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url()); });
try {
  await page.goto(PREVIEW + '/.me');
  await page.waitForFunction(() => !!document.querySelector('[data-gui-node-id$="qr.status"][aria-label="Connected"]'), null, { timeout: 20000 }).catch(() => {});
  const pre = await state();
  check('1. the QR is green before sign-in (monad checks; no /nrp needed)', pre.status.includes('Connected'), JSON.stringify(pre.status));
  check('2. the page names the namespace its monad answered (' + ROOT + ')', pre.text.includes(ROOT) && !pre.text.includes('cleaker.me'), pre.text.slice(0, 160));
  check('2b. no "@ surface" drawn', !/ @ /.test(pre.text), pre.text.slice(0, 160));
  if (SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: SHOTS + '/local-before-signin.png' }); await page.locator('[data-gui-node-id$="landing.qr"]').first().screenshot({ path: SHOTS + '/local-green-dot.png' }).catch(() => {}); }

  await page.locator('[data-gui-node-id="GUI.window.layout.content.landing.qr.code"]').click();
  await page.locator('input[aria-label="Username"]').fill(username);
  await page.locator('input[aria-label="Username"]').press('Enter');
  await page.locator('input[type="password"]').first().fill(password);
  const atSubmit = await state();
  check('5b. still green with the form filled, just before signing in', atSubmit.status.includes('Connected'), JSON.stringify(atSubmit.status));
  await page.locator('[data-gui-node-id$=".submit"]').click();
  await page.waitForFunction((n) => document.body.innerText.includes(n), full, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const post = await state();
  check('3. signed in with a username as ' + full, post.text.includes(full), post.text.slice(0, 200));
  check('3b. the sign-in went to the local monad, nowhere else', posts.length > 0 && posts.every((u) => u.startsWith(PREVIEW)), JSON.stringify(posts.slice(0, 4)));
  check('4. the address is one namespace: no "@ surface", no cleaker.me', !/ @ /.test(post.text) && !post.text.includes('cleaker.me'), post.text.slice(0, 200));
  // the signed-in shell draws the identity capsule (no status dot there, as before): green is pinned at the door (1, 5b)
  check('5. the signed-in capsule names that one namespace', await page.locator('[data-gui-node-id^="GUI.window.layout.marks.identity"]').count() > 0 && post.text.includes(full));
  if (SHOTS) await page.screenshot({ path: SHOTS + '/local-signed-in.png' });

  // an old preview link (?ns=cleaker.me&transport=<this page>) stays on the local namespace
  const old = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await old.goto(PREVIEW + '/.me?ns=cleaker.me&transport=' + encodeURIComponent(PREVIEW));
  await old.waitForTimeout(4000);
  const oldText = (await old.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  check('6. ?ns=cleaker.me does not override the local monad', oldText.includes(ROOT) && !oldText.includes('cleaker.me'), oldText.slice(0, 160));
} finally {
  await browser.close();
}
console.log(failed ? 'localNamespace.live: ' + failed + ' FAILED' : 'localNamespace.live: ok');
process.exit(failed ? 1 : 0);
