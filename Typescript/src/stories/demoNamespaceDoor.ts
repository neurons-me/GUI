// Local door for Getting Started / Namespace: this Storybook page is the namespace
// (case 1). It answers its own /gateway-identity, /__surface, claim and sign-in
// so login stays here instead of being sent to cleaker.me, which refuses this origin.
import type { ConnectionSeams } from '@/gui/All.This/Cleaker/useQRConnect';
import { mockChannel } from '@/gui/All.This/Cleaker/storyMocks';

const STORE = 'gui:demo-namespace:claims';

function readClaims(): Record<string, string> {
  try {
    if (typeof sessionStorage === 'undefined') return {};
    const raw = sessionStorage.getItem(STORE);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeClaims(claims: Record<string, string>) {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(STORE, JSON.stringify(claims));
}

// The key each claim recorded: the real monad opens a namespace for the key its claim recorded (claim/records.ts), not
// for an identity hash, which a sign-in's proof need not repeat. The demo compares the same thing.
const KEYS = 'gui:demo-namespace:keys';

function readKeys(): Record<string, string> {
  try {
    const parsed = typeof sessionStorage === 'undefined' ? {} : JSON.parse(sessionStorage.getItem(KEYS) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeKey(namespace: string, publicKey: string) {
  if (typeof sessionStorage === 'undefined') return;
  sessionStorage.setItem(KEYS, JSON.stringify({ ...readKeys(), [namespace]: publicKey }));
}

function proofKey(body: any): string {
  return String(body?.proof?.publicKey || '').trim();
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input;
  if (input instanceof URL) return input.href;
  return String((input as Request).url || '');
}

async function bodyOf(input: RequestInfo | URL, init?: RequestInit): Promise<any> {
  const raw = init?.body;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return null; }
  }
  if (typeof input !== 'string' && !(input instanceof URL) && typeof (input as Request).clone === 'function') {
    try { return await (input as Request).clone().json(); } catch { return null; }
  }
  return null;
}

function proofHash(body: any): string {
  const proof = body?.proof;
  return String(proof?.identityHash || proof?.identity?.hash || '').trim();
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

// The namespace this door answers for: the machine's own root, as the real local door: `<user>.localhost` is a user of it. A one-label name that is not
// `localhost` (it was `namespace`) is read by cleaker as a whole domain (`gwdemo.namespace` has no user part), so a claim's
// proof never matched it (PROOF_NAMESPACE_MISMATCH) and no story could sign in.
export const DEMO_NAMESPACE = 'localhost';

export const demoNamespaceFetch: typeof fetch = async (input, init) => {
  const url = urlOf(input);
  const method = String(init?.method || (typeof input !== 'string' && !(input instanceof URL) ? (input as Request).method : 'GET') || 'GET').toUpperCase();

  if (/\/gateway-identity(\?|$)/.test(url)) {
    return json({ gatewayId: 'gui-demo', bootstrapped: true });
  }

  if (/\/__surface(\?|$)/.test(url)) {
    return json({
      monadId: 'gui-demo',
      namespace: DEMO_NAMESPACE,
      surfaceEntry: { monadId: 'gui-demo', resources: ['claims'] },
      target: { namespace: { me: DEMO_NAMESPACE } },
    });
  }

  // The claims directory the top-bar search and /users read from (`GET /` on
  // this page's origin, which the story uses as the monad). Only identities
  // claimed through this door in this tab; nothing decorative, no other host.
  if (method === 'GET') {
    try {
      const parsed = new URL(url, typeof window !== 'undefined' ? window.location.href : 'http://localhost');
      const pageOrigin = typeof window !== 'undefined' ? window.location.origin : '';
      if (parsed.pathname === '/' && (!pageOrigin || parsed.origin === pageOrigin)) {
        const users = Object.entries(readClaims()).map(([ns, identityHash]) => ({
          username: String(ns).split('.')[0] || String(ns),
          identityHash,
          publicKey: '',
          createdAt: 0,
          updatedAt: 0,
        }));
        return json({ users });
      }
    } catch {
      // Not a URL we can parse: fall through.
    }
  }

  if (method === 'POST' && /\/claims\/signIn(\?|$)/.test(url)) {
    const body = await bodyOf(input, init);
    const namespace = String(body?.namespace || '').trim();
    const hash = proofHash(body);
    if (!namespace || !hash) return json({ ok: false, error: 'INVALID_CLAIM' });
    const claims = readClaims();
    const stored = claims[namespace];
    if (!stored) return json({ ok: false, error: 'CLAIM_NOT_FOUND' });
    // the key the claim recorded (a claim made before keys were recorded falls back to its identity hash)
    const recordedKey = readKeys()[namespace];
    if (recordedKey ? recordedKey !== proofKey(body) : stored !== hash) return json({ ok: false, error: 'CLAIM_VERIFICATION_FAILED' });
    return json({ ok: true, namespace, identityHash: stored, openedAt: Date.now(), memories: [] });
  }

  if (method === 'POST' && (/\/me\/kernel:claim\//.test(url) || /\/me\/kernel%3Aclaim\//.test(url))) {
    const body = await bodyOf(input, init);
    const namespace = String(body?.namespace || '').trim();
    const hash = proofHash(body);
    if (!namespace || !hash) return json({ ok: false, error: 'INVALID_CLAIM' });
    const claims = readClaims();
    if (claims[namespace] && claims[namespace] !== hash) {
      return json({ ok: false, error: 'IDENTITY_MISMATCH' });
    }
    claims[namespace] = hash;
    writeClaims(claims);
    if (proofKey(body)) writeKey(namespace, proofKey(body));
    return json({ ok: true, namespace, identityHash: hash, createdAt: Date.now() });
  }

  if (method === 'POST') {
    const body = await bodyOf(input, init);
    const operation = String(body?.operation || '').trim();
    if (operation === 'open' || operation === 'signIn') {
      return demoNamespaceFetch(new URL('/claims/signIn', url).href, { ...init, method: 'POST', body: JSON.stringify(body) });
    }
    if (operation === 'claim') {
      return demoNamespaceFetch(new URL(`/me/kernel:claim/${encodeURIComponent(String(body?.namespace || ''))}`, url).href, {
        ...init,
        method: 'POST',
        body: JSON.stringify(body),
      });
    }
  }

  return fetch(input, init);
};

// The channel too: this page's own door answers it (the namespace is here); any other host does not exist in the demo.
// Without it the QR opens a real WebSocket to Storybook, which has no /nrp, and the root reads as an error.
const PAGE_HOSTS = [DEMO_NAMESPACE, ...(typeof window !== 'undefined' ? [window.location.host, window.location.hostname] : ['localhost'])];

export const demoNamespaceSeams: ConnectionSeams = {
  fetchImpl: demoNamespaceFetch,
  useChannel: mockChannel((host) => (PAGE_HOSTS.includes(host) ? 'connect' : 'error'), 300),
};
