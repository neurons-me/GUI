// signAndWrite(expression, value, { namespace }) with a fake transport (GRO-43 follow-up). The disposable-monad version, which
// pins the monad's own refusal of a non-owner, is tests/signAndWriteNamespace.live.test.ts.
import assert from 'node:assert/strict';
import { normalizeProofMessage } from 'this.me';
import { createCleakerSession } from '../src/core/session/createCleakerSession';

const ROOT = 'gw.test';
const calls: Array<{ method: string; url: string; headers: Record<string, string>; body: any }> = [];
const heads: Record<string, string> = { ['ana.' + ROOT]: 'head-ana', [ROOT]: 'head-root' };
const fakeFetch: typeof fetch = (async (url: any, init: any = {}) => {
  const u = new URL(String(url));
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ method: init.method || 'GET', url: u.pathname + u.search, headers: Object.fromEntries([...new Headers(init.headers || {}).entries()]), body });
  const ok = (extra: object) => new Response(JSON.stringify({ ok: true, ...extra }), { status: 200 });
  if (/\/claims\/signIn$/.test(u.pathname)) {
    const ns = String(body.namespace);
    return ok({ namespace: ns, identityHash: String(body.proof?.identityHash || 'hash'), memories: [], openedAt: Date.now(), target: { namespace: { me: ns, host: '127.0.0.1' }, operation: 'open', path: '/' } });
  }
  if (u.pathname === '/api/v1/write-head') {
    const ns = u.searchParams.get('namespace') || '';
    return ok({ expectedHeadHash: heads[ns] ?? null, target: { namespace: { me: ns, host: '127.0.0.1' }, operation: 'read', path: '/' } });
  }
  if (init.method === 'POST' && body?.operation === 'write') {
    const ns = new Headers(init.headers || {}).get('x-forwarded-host') || String(body.namespace || '');
    return ok({ memoryHash: 'm1', timestamp: Date.now(), target: { namespace: { me: ns, host: '127.0.0.1' }, operation: 'write', path: body.expression } });
  }
  return new Response(JSON.stringify({ ok: false, error: 'NOT_FOUND' }), { status: 404 });
}) as any;

const session: any = createCleakerSession({ username: 'ana', password: 'ana-password', namespace: ROOT, transportOrigin: 'http://monad.local', fetchImpl: fakeFetch } as any);
await session.open('ana.' + ROOT);
const writes = () => calls.filter((c) => c.method === 'POST' && c.body?.operation === 'write');

// 1. no option: the session's own namespace, as before
calls.length = 0;
await session.signAndWrite('profile.note', 'hello');
assert.equal(calls.filter((c) => c.url.startsWith('/api/v1/write-head')).map((c) => c.url).join(), '/api/v1/write-head?namespace=ana.' + ROOT);
const w1 = writes()[0].body;
const fields1 = { operation: 'write', expression: 'profile.note', value: 'hello', identityHash: session.identityHash, namespace: 'ana.' + ROOT, expectedHeadHash: 'head-ana' };
assert.equal(w1.namespace, 'ana.' + ROOT);
assert.equal(w1.expectedHeadHash, 'head-ana');
assert.equal(w1.signedPayload, normalizeProofMessage(fields1), 'byte-identical signed payload to the previous behavior');
assert.equal(writes()[0].url, '/', 'posted to the session\'s own namespace');
assert.equal(session.read('profile.note'), 'hello', 'mirrored into the local kernel');
const sig1 = w1.signature;

// 1b. an explicit option equal to the active namespace is the same thing
calls.length = 0;
await session.signAndWrite('profile.note', 'hello', { namespace: 'ana.' + ROOT });
assert.equal(writes()[0].body.signedPayload, w1.signedPayload);
assert.equal(writes()[0].body.signature, sig1, 'same key, same payload, same signature (Ed25519 is deterministic)');

// 2. another namespace: its head, its name in the signed fields and the body, the same key and identity
calls.length = 0;
const value = { type: 'redirect', target: 'https://x.example' };
await session.signAndWrite('netget.domains.x__DOT__example', value, { namespace: ROOT });
assert.equal(calls.filter((c) => c.url.startsWith('/api/v1/write-head')).map((c) => c.url).join(), '/api/v1/write-head?namespace=' + ROOT, 'the head of THAT namespace');
const w2 = writes()[0];
const fields2 = { operation: 'write', expression: 'netget.domains.x__DOT__example', value, identityHash: session.identityHash, namespace: ROOT, expectedHeadHash: 'head-root' };
assert.equal(w2.body.namespace, ROOT, 'the body names it');
assert.equal(w2.body.expectedHeadHash, 'head-root');
assert.equal(w2.body.identityHash, session.identityHash, 'the session\'s own identityHash');
assert.equal(w2.body.signedPayload, normalizeProofMessage(fields2), 'the signed fields carry it');
assert.equal(w2.headers['x-forwarded-host'], ROOT, 'the request is addressed to it');
assert.notEqual(w2.body.signature, sig1);
assert.equal(session.read('netget.domains.x__DOT__example') ?? '', '', 'not mirrored into the local kernel when it is not the active namespace');
assert.equal(session.semanticNamespace, 'ana.' + ROOT, 'the session stays bound to its own namespace');

// 3. the client does not check ownership: a head the monad cannot give (no claim) is the monad's answer, not a local refusal
heads['other.test'] = 'h';
calls.length = 0;
await session.signAndWrite('a.b', 1, { namespace: 'other.test' });
assert.equal(writes()[0].body.namespace, 'other.test', 'sent as asked; the monad decides');

console.log('signAndWriteNamespace: ok');
