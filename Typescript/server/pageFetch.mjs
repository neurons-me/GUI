// Dev/demo-only page reader for the URL graph playground (demo/urlGraph.html): GET /__page?url=<http(s) URL>.
// A browser cannot read another site's HTML (CORS), so this local server reads it on the page's behalf -- a request
// made for someone else, so it carries the same guard the monad applies to its mesh bridge:
//   * http(s) only, no credentials in the URL;
//   * every address the host resolves to must be public: never loopback, private, link-local (cloud metadata),
//     carrier-grade NAT, unique-local, multicast or unspecified -- checked again on every redirect (at most 3);
//   * GET only, no cookies or auth sent, 8 s timeout, at most 3 MB read, only text/html (or text/*) bodies returned.
// Not part of any build: registered by vite.config.js for the demo server only.
import { lookup } from 'node:dns/promises';
import net from 'node:net';

export const PAGE_FETCH_PATH = '/__page';
const MAX_BYTES = 3 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

function ipv4Private(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
}

export function isPublicAddress(ip) {
  if (net.isIPv4(ip)) return !ipv4Private(ip);
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === '::' || v === '::1') return false;
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
    if (mapped) return !ipv4Private(mapped[1]);
    if (/^f[cd]/.test(v) || /^fe[89ab]/.test(v) || /^ff/.test(v)) return false; // unique-local, link-local, multicast
    return true;
  }
  return false;
}

async function assertPublic(u) {
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw Object.assign(new Error('only http(s)'), { code: 400 });
  if (u.username || u.password) throw Object.assign(new Error('no credentials in the URL'), { code: 400 });
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addrs.length || !addrs.every((a) => isPublicAddress(a.address))) throw Object.assign(new Error('not a public address'), { code: 403 });
}

export async function fetchPublicPage(target, fetchImpl = fetch) {
  let u = new URL(target);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    await assertPublic(u);
    const res = await fetchImpl(u.href, { method: 'GET', redirect: 'manual', credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'text/html,*/*;q=0.5' } });
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) { u = new URL(res.headers.get('location'), u); continue; }
    const contentType = res.headers.get('content-type') || '';
    let body = '';
    if (/^text\//i.test(contentType) || /html/i.test(contentType)) {
      const reader = res.body?.getReader();
      const chunks = []; let size = 0;
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BYTES) { await reader.cancel(); break; }
        chunks.push(value);
      }
      body = new TextDecoder().decode(Buffer.concat(chunks.map((c) => Buffer.from(c))));
    } else {
      await res.body?.cancel();
    }
    return { status: res.status, contentType, body, finalUrl: u.href };
  }
  throw Object.assign(new Error('too many redirects'), { code: 508 });
}

export function pageFetchMiddleware({ fetchImpl } = {}) {
  return async (req, res, next) => {
    const url = new URL(req.url || '/', 'http://local');
    if (url.pathname !== PAGE_FETCH_PATH) return next();
    if (req.method !== 'GET') { res.statusCode = 405; return res.end(); }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.setHeader('cache-control', 'no-store');
    try {
      const page = await fetchPublicPage(String(url.searchParams.get('url') || ''), fetchImpl);
      res.end(JSON.stringify(page));
    } catch (e) {
      res.statusCode = e?.code && Number.isInteger(e.code) ? e.code : 502;
      res.end(JSON.stringify({ status: 0, error: e instanceof Error ? e.message : String(e) }));
    }
  };
}
