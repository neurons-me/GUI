// The PWA kit's pure part (no Vite, no DOM): the web app manifest, the head tags, the register snippet and the service worker,
// so a site opts in from its build (vite-plugin.mjs) and a test can run the very worker a site would ship.
//
// What the service worker is for: installability (Chrome needs one with a fetch handler) and an app shell that opens offline.
// What it never is: a cache of the namespace. It only ever answers
//   - a page navigation (network first; offline, the shell it last saw at "/"), and
//   - the site's own build files (/assets/, /pwa/, the manifest, the icons: cache first; their names carry the build).
// Every other request -- POST, cross-origin, anything with an Authorization header, the namespace's own paths (the surface,
// claims, sign-in, the tree, the websocket) -- is not intercepted at all: the browser handles it as if no worker existed.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_ICONS = [
  { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];
/** The icon files this kit ships (public/pwa/), generated from the cleaker mark by make-icons.mjs. */
export const ICON_FILES_DIR = path.resolve(here, '../../public/pwa');

/** Paths the worker never touches, even for a GET: they belong to the namespace (the monad behind the page), not to the app shell. */
export const NEVER_INTERCEPT = ['/__', '/claims', '/me/', '/nrp', '/check-auth', '/.well-known', '/api/', '/auth', '/login', '/sign'];
/** Build files the worker may serve cache first. */
export const STATIC_PREFIXES = ['/assets/', '/pwa/'];
export const STATIC_FILES = ['/manifest.webmanifest', '/favicon.png', '/favicon.ico'];

export function buildWebManifest(o = {}) {
  const name = o.name || 'cleaker.me';
  const m = {
    id: o.id || '/',
    name,
    short_name: o.shortName || name,
    description: o.description,
    start_url: o.startUrl || '/',
    scope: o.scope || '/',
    display: o.display || 'standalone',
    orientation: o.orientation,
    theme_color: o.themeColor || '#4fa99b',
    background_color: o.backgroundColor || '#ffffff',
    lang: o.lang,
    categories: o.categories,
    icons: o.icons || DEFAULT_ICONS,
    // A later "sites" list can offer its entries as the app's shortcuts (right-click the icon): [{ name, url }].
    shortcuts: o.shortcuts && o.shortcuts.length ? o.shortcuts : undefined,
    launch_handler: { client_mode: 'navigate-existing' },
  };
  return JSON.parse(JSON.stringify(m)); // drops the undefined keys
}

/** The tags a page needs in <head> to be installable and to get the browser's colour (Vite's transformIndexHtml shape). */
export function pwaHeadTags(o = {}) {
  const icon = (o.icons || DEFAULT_ICONS).find((i) => i.purpose === 'any' && i.sizes === '192x192') || DEFAULT_ICONS[0];
  return [
    { tag: 'link', attrs: { rel: 'manifest', href: o.manifestHref || '/manifest.webmanifest' }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'theme-color', content: o.themeColor || '#4fa99b' }, injectTo: 'head' },
    { tag: 'link', attrs: { rel: 'apple-touch-icon', href: icon.src }, injectTo: 'head' },
    { tag: 'meta', attrs: { name: 'mobile-web-app-capable', content: 'yes' }, injectTo: 'head' },
  ];
}

/** The script that registers the worker once the page has loaded (secure contexts only; localhost and 127.0.0.1 count). */
export function registerSnippet(o = {}) {
  return "if ('serviceWorker' in navigator && window.isSecureContext) { addEventListener('load', function () { navigator.serviceWorker.register(" +
    JSON.stringify(o.swUrl || '/sw.js') + ", { scope: " + JSON.stringify(o.scope || '/') + " }).catch(function () {}); }); }";
}

/** The service worker, as the text a site serves at <scope>sw.js. version names its cache (a new build replaces the old one). */
export function serviceWorkerSource(o = {}) {
  const tpl = fs.readFileSync(path.join(here, 'sw.template.js'), 'utf8');
  const j = (v) => JSON.stringify(v);
  return tpl
    .replace('__VERSION__', j(String(o.version || 'dev')))
    .replace('__SHELL__', j([...new Set(['/', '/manifest.webmanifest', ...(o.shell || [])])]))
    .replace('__NEVER__', j(o.neverIntercept || NEVER_INTERCEPT))
    .replace('__STATIC_PREFIXES__', j(o.staticPrefixes || STATIC_PREFIXES))
    .replace('__STATIC_FILES__', j(o.staticFiles || STATIC_FILES));
}

