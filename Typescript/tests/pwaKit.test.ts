// The PWA kit (scripts/pwa): the manifest is installable, and the service worker a site would ship answers the app shell only --
// never a write, never another origin, never anything signed, never the namespace's own paths. The worker's own text runs here in a
// vm with a fake caches / fetch / self.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { buildWebManifest, pwaHeadTags, registerSnippet, serviceWorkerSource } from '../scripts/pwa/core.mjs';
import { thisGuiPwa } from '../scripts/pwa/vite-plugin.mjs';

const mkHeaders = (h: Record<string, string> = {}) => ({ has: (k: string) => k.toLowerCase() in h, get: (k: string) => h[k.toLowerCase()] ?? null });

async function main() {
  // 1. the manifest: what Chrome needs to offer "Install" (name, start_url, display standalone, 192 + 512 icons) and a maskable one
  const m = buildWebManifest({ name: 'cleaker.me', shortName: 'cleaker', themeColor: '#4fa99b', backgroundColor: '#eaf3f3' });
  assert.equal(m.name, 'cleaker.me'); assert.equal(m.short_name, 'cleaker');
  assert.equal(m.start_url, '/'); assert.equal(m.scope, '/'); assert.equal(m.id, '/'); assert.equal(m.display, 'standalone');
  assert.equal(m.theme_color, '#4fa99b'); assert.equal(m.background_color, '#eaf3f3');
  assert.ok(m.icons.some((i: any) => i.sizes === '192x192' && i.purpose === 'any'));
  assert.ok(m.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'any'));
  assert.ok(m.icons.some((i: any) => i.sizes === '512x512' && i.purpose === 'maskable'));
  assert.ok(!('description' in m) && !('shortcuts' in m), 'no undefined keys, no empty shortcuts');
  assert.deepEqual(buildWebManifest({ shortcuts: [{ name: 'Sites', url: '/sites' }] }).shortcuts, [{ name: 'Sites', url: '/sites' }]);
  assert.equal(buildWebManifest().short_name, 'cleaker.me');

  // 2. the head tags, the register snippet, the plugin's shape
  const tags = pwaHeadTags({ themeColor: '#123456' });
  assert.ok(tags.some((t: any) => t.attrs.rel === 'manifest' && t.attrs.href === '/manifest.webmanifest'));
  assert.ok(tags.some((t: any) => t.attrs.name === 'theme-color' && t.attrs.content === '#123456'));
  assert.match(registerSnippet(), /isSecureContext/); assert.match(registerSnippet(), /"\/sw\.js"/);
  assert.equal(thisGuiPwa().name, 'this-gui-pwa'); assert.equal(thisGuiPwa().apply, 'build');

  // 3. the worker, run for real
  const sw = serviceWorkerSource({ version: 'v1', shell: ['/assets/app-abc.js'] });
  const store = new Map<string, Map<string, any>>();
  const listeners: Record<string, (e: any) => any> = {};
  const fetched: string[] = [];
  let online = true;
  const resp = (body: string, type = 'text/html') => ({ ok: true, type: 'basic', body, clone() { return this; }, headers: { get: (k: string) => (k.toLowerCase() === 'content-type' ? type : null) } });
  const keyOf = (k: any) => { const u = typeof k === 'string' ? k : k.url; return u.replace('https://x.test', ''); };
  const fakeCaches = {
    async open(name: string) { if (!store.has(name)) store.set(name, new Map()); const c = store.get(name)!; return { async put(k: any, v: any) { c.set(keyOf(k), v); } }; },
    async keys() { return [...store.keys()]; },
    async delete(n: string) { return store.delete(n); },
    async match(k: any) { for (const c of store.values()) { const h = c.get(keyOf(k)); if (h) return h; } return undefined; },
  };
  const sandbox: any = {
    self: { location: { origin: 'https://x.test' }, addEventListener(t: string, f: any) { listeners[t] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} } },
    caches: fakeCaches, URL,
    Request: class { url: string; headers: any; constructor(u: string, init: any = {}) { this.url = u; this.headers = init.headers || {}; } },
    fetch: async (r: any) => {
      const u = keyOf(r); fetched.push(u + (r.headers && r.headers.accept ? ' [accept ' + r.headers.accept + ']' : ''));
      if (!online) throw new TypeError('offline');
      return u === '/' ? resp('<html>shell</html>') : resp('file ' + u, 'text/javascript');
    },
    console,
  };
  vm.runInNewContext(sw, sandbox);
  assert.ok(listeners.install && listeners.activate && listeners.fetch, 'a fetch handler exists (what Chrome needs for installability)');

  // install: the shell is precached, "/" asked as a page asks for it; activate: an older build's cache goes
  store.set('this-gui-pwa-old', new Map()); store.set('someone-elses-cache', new Map());
  let waited: Promise<any> | null = null;
  listeners.install({ waitUntil: (p: Promise<any>) => { waited = p; } }); await waited;
  assert.ok(fetched.includes('/ [accept text/html]'), fetched.join(' | '));
  assert.ok(store.get('this-gui-pwa-v1')!.has('/') && store.get('this-gui-pwa-v1')!.has('/assets/app-abc.js'));
  listeners.activate({ waitUntil: (p: Promise<any>) => { waited = p; } }); await waited;
  assert.ok(!store.has('this-gui-pwa-old') && store.has('this-gui-pwa-v1') && store.has('someone-elses-cache'), 'only this kit\'s older caches are dropped');

  // the fetch handler: returns the promise handed to respondWith, or null when the request is not intercepted
  const ask = (url: string, o: { method?: string; mode?: string; headers?: Record<string, string>; origin?: string } = {}) => {
    let responded: Promise<any> | null = null;
    listeners.fetch({ request: { method: o.method || 'GET', url: (o.origin || 'https://x.test') + url, mode: o.mode || 'cors', headers: mkHeaders(o.headers) }, respondWith: (p: Promise<any>) => { responded = p; } });
    return responded;
  };
  // never intercepted: writes, sign-in, claims, another origin, anything signed, the namespace's own paths (also as page loads)
  for (const [what, r] of [
    ['POST /', ask('/', { method: 'POST' })],
    ['PUT /claims/x', ask('/claims/x', { method: 'PUT' })],
    ['GET /claims/open', ask('/claims/open')],
    ['GET /__surface', ask('/__surface')],
    ['GET /me/keys', ask('/me/keys')],
    ['GET /nrp', ask('/nrp')],
    ['GET /check-auth', ask('/check-auth')],
    ['GET /api/x', ask('/api/x')],
    ['GET /.well-known/x', ask('/.well-known/x')],
    ['signed GET /profile', ask('/profile', { headers: { authorization: 'Bearer x' } })],
    ['signed GET /assets/a.js', ask('/assets/a.js', { headers: { authorization: 'Bearer x' } })],
    ['cross-origin /assets/a.js', ask('/assets/a.js', { origin: 'https://evil.test' })],
    ['navigate /claims/x', ask('/claims/x', { mode: 'navigate' })],
    ['GET /profile (the tree, not a build file)', ask('/profile')],
    ['GET /users (not a build file)', ask('/users')],
  ] as const) assert.equal(r, null, what + ' must not be intercepted');

  // intercepted: build files cache first, page loads network first with the shell as the offline answer
  const a1 = await ask('/assets/new-123.js'); assert.equal(a1.body, 'file /assets/new-123.js');
  assert.ok(store.get('this-gui-pwa-v1')!.has('/assets/new-123.js'), 'a build file is kept');
  online = false;
  assert.equal((await ask('/assets/new-123.js')).body, 'file /assets/new-123.js', 'cache first: offline it still answers');
  assert.equal((await ask('/', { mode: 'navigate' })).body, '<html>shell</html>', 'offline: the shell opens');
  assert.equal((await ask('/some/deep/link', { mode: 'navigate' })).body, '<html>shell</html>', 'offline: any page falls back to the shell');
  await assert.rejects(() => ask('/assets/never-seen.js') as Promise<any>, /offline/, 'a build file never seen is not made up');
  online = true;
  assert.equal((await ask('/', { mode: 'navigate' })).body, '<html>shell</html>');
  // The QR.me SVG icon (scripts/pwa/qrme-svg.mjs): valid SVG, drawn in the theme's colours, no frames, maskable filling the Dock squircle.
  {
    const S = await import('../scripts/pwa/qrme-svg.mjs');
    const muiDark = { mode: 'dark', primary: '#90caf9', primaryLight: 'rgb(166, 212, 250)', primaryDark: 'rgb(100, 141, 174)', background: '#121214', paper: '#161618', section: '#1a1a1a', textPrimary: '#ffffff' };
    const lunaDark = { mode: 'dark', primary: '#a692f4', background: '#0f1016', paper: '#12131b', section: '#1a1a1a', textPrimary: '#ffffff' };
    const c1 = S.qrMeIconColors(muiDark), c2 = S.qrMeIconColors(lunaDark);
    for (const variant of ['any', 'maskable', 'favicon']) {
      const svg = S.qrMeIconSvg({ size: 512, colors: c1, variant });
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.trim().endsWith('</svg>'), variant + ': is an SVG document');
      assert.equal((svg.match(/<svg/g) || []).length, 1);
      assert.ok(!/NaN|undefined/.test(svg), variant + ': no NaN/undefined');
      const open = (svg.match(/<(rect|path|stop|feGaussianBlur|linearGradient|filter|defs|title)\b/g) || []).length;
      assert.ok(open >= 4, variant + ': has drawn shapes');
      assert.ok(!/stroke|filter|rx=|linearGradient/.test(svg), variant + ': no frame, ring, rim, glow or rounded tile');
      assert.equal((svg.match(/<rect\b/g) || []).length, 1, variant + ': one background rect, nothing else boxed');
    }
    const any = S.qrMeIconSvg({ size: 512, colors: c1 });
    assert.ok(any.includes('fill="#90caf9"'), 'modules use the theme primary (MUI dark light blue)');
    assert.ok(any.includes('fill="#121214"'), 'tile uses the theme background');
    const luna = S.qrMeIconSvg({ size: 512, colors: c2 });
    assert.ok(luna.includes('fill="#a692f4"') && !luna.includes('#90caf9'), 'another theme gives its own colours');
    assert.notEqual(c1.ink, c2.ink);
    const fromVars = S.paletteFromCssVars((n: string) => ({ '--palette-primary-main': '#90caf9', '--palette-background-default': '#121214', '--palette-background-paper': '#161618' } as Record<string, string>)[n] || '', 'dark');
    assert.equal(S.qrMeIconColors(fromVars).ink, c1.ink, 'colours read from the live CSS variables match');
    assert.ok(S.qrMeIconDataUri({ colors: c1 }).startsWith('data:image/svg+xml'));
    assert.equal(S.QRME_MODULES.rows.length, 37);
    const gAny = S.qrMeIconGeometry({ variant: 'any' }), gMask = S.qrMeIconGeometry({ variant: 'maskable' });
    assert.ok(gAny.quietModules <= 1.01 && gAny.codeFrac > 0.94, 'any: the code edge to edge, one-module quiet zone');
    // maskable: Chrome uses it in the macOS Dock (squircle mask): big, with the finder corners kept inside the squircle
    assert.ok(gMask.codeFrac >= 0.8 && gMask.codeFrac <= 0.86, 'maskable: the code fills the squircle, with a margin');
    const mask = S.qrMeIconSvg({ size: 512, colors: c1, variant: 'maskable' });
    assert.ok(/<rect width="512" height="512" fill="#121214"/.test(mask), 'maskable: full-bleed background');
    // the 3D app icon (qrMeIconSvg3d): edge to edge, no drawn frame, depth from light (gradients, bevel, shadows)
    for (const style of ['emboss', 'glass', 'depth', 'keys']) {
      const svg = S.qrMeIconSvg3d({ size: 512, style });
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && svg.trim().endsWith('</svg>'), style + ': is an SVG document');
      assert.ok(!/NaN|undefined/.test(svg), style + ': no NaN/undefined');
      assert.ok(svg.includes('Gradient') && svg.includes('<filter'), style + ': lit with gradients and filters');
      assert.ok(!/stroke=/.test(svg), style + ': no outline, ring or frame');
      assert.ok(svg.includes('M0 ') || svg.includes('x="0"') || /M-0\.\d+ /.test(svg) || /x="[0-9.]+"/.test(svg), style + ': draws modules');
    }
    assert.ok(S.ICON3D_ME.px >= 1.35, 'the .me is big (bitmap pixel >= 1.35 modules)');
    assert.ok(S.ICON3D_ME.margin >= 0.75 * S.ICON3D_ME.px, 'the .me keeps its air (cleared margin >= 0.75 of a .me pixel)');
    // the default install icon (Sui t284u): flat theme colours, edge to edge, the big .me
    {
      const flat = S.qrMeIconSvg3d({ size: 512, style: 'flat', colors: c1 });
      assert.ok(flat.startsWith('<svg xmlns="http://www.w3.org/2000/svg"') && flat.trim().endsWith('</svg>') && !/NaN|undefined/.test(flat), 'flat: an SVG document');
      assert.ok(!/Gradient|<filter|stroke=|rx=/.test(flat), 'flat: no gradient, filter, outline or rounded tile');
      assert.equal((flat.match(/<rect\b/g) || []).length, 1, 'flat: one background rect');
      assert.ok(flat.includes('fill="#121214"') && flat.includes('fill="' + c1.ink + '"'), 'flat: theme background and ink');
      assert.ok(/M-0\.\d+ -0\.\d+h/.test(flat), 'flat: edge to edge (the first module starts at the canvas corner)');
    }
    console.log('pwaKit: qrme svg ok');
  }

  console.log('pwaKit: ok');
}
main().catch((e) => { console.error(e); process.exit(1); });

