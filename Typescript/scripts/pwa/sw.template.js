// this.gui PWA service worker (generated from scripts/pwa/sw.template.js). Cache: the app shell only.
// It never caches or answers the namespace, sign-in or any API: those requests are not intercepted at all.
const CACHE = 'this-gui-pwa-' + __VERSION__;
const SHELL = __SHELL__;
const NEVER = __NEVER__;
const STATIC_PREFIXES = __STATIC_PREFIXES__;
const STATIC_FILES = __STATIC_FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // The shell is fetched as a page asks for it (Accept: text/html at "/"): a namespace answers its tree to anything else.
    await Promise.all(SHELL.map(async (path) => {
      try {
        const res = await fetch(new Request(path, { cache: 'reload', headers: path === '/' ? { accept: 'text/html' } : {} }));
        if (res.ok && (path !== '/' || /text\/html/.test(res.headers.get('content-type') || ''))) await cache.put(path, res);
      } catch (e) { /* best effort: installability does not depend on the precache */ }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.indexOf('this-gui-pwa-') === 0 && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

const never = (path) => NEVER.some((p) => path === p || path.indexOf(p) === 0);
const isStatic = (path) => STATIC_FILES.indexOf(path) !== -1 || STATIC_PREFIXES.some((p) => path.indexOf(p) === 0);

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // writes, sign-in, claims: never
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return; // another site's: never
  if (req.headers.has('authorization')) return; // anything signed: never
  if (never(url.pathname)) return; // the namespace's own paths: never
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        if (url.pathname === '/' && res.ok && /text\/html/.test(res.headers.get('content-type') || '')) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/', copy)).catch(() => {});
        }
        return res;
      } catch (err) {
        const shell = await caches.match('/');
        if (shell) return shell; // offline: the shell opens; the namespace says it cannot be reached
        throw err;
      }
    })());
    return;
  }
  if (isStatic(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {}); }
      return res;
    })());
  }
  // anything else: not intercepted
});

