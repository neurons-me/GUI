// The .me address typed into the QR's editor: read back into namespace, path, selector, surface and transport.
import assert from 'node:assert/strict';
import { formatNrpEdit, parseNrpEdit } from '../src/react/nrpEdit';

const here = { localRoot: 'localhost', confirmedRoot: null };
const ok = (text: string, ctx = here) => {
  const r = parseNrpEdit(text, ctx);
  assert.ok(r.ok, text + ' should parse: ' + (!r.ok ? r.error : ''));
  return r as Extract<ReturnType<typeof parseNrpEdit>, { ok: true }>;
};
const bad = (text: string) => {
  const r = parseNrpEdit(text, here);
  assert.equal(r.ok, false, JSON.stringify(text) + ' should be refused');
  assert.ok(!r.ok && r.error.length > 0, 'a refusal says why');
  return r;
};

// plain roots stay plain roots
for (const [text, ns] of [['cleaker.me', 'cleaker.me'], ['b.test', 'b.test'], ['ana.cleaker.me', 'ana.cleaker.me'], ['  Cleaker.ME ', 'cleaker.me'], ['localhost', 'localhost'], ['local.cleaker', 'local.cleaker'], ['127.0.0.1', '127.0.0.1']]) {
  const r = ok(text);
  assert.equal(r.namespace, ns, text);
  assert.equal(r.path, '/', text + ' is at its root');
  assert.equal(r.selector, null);
  assert.equal(r.surface, null);
}
// another host is reached at that host; the page's own roots by the page
assert.equal(ok('cleaker.me').transport, 'https://cleaker.me');
assert.equal(ok('cleaker.me').transportFrom, 'remote');
assert.equal(ok('localhost').transport, null);
assert.equal(ok('cleaker.me', { localRoot: 'cleaker.me', confirmedRoot: null }).transport, null, 'the page IS cleaker.me');

// the scheme, in any case, is only the scheme
for (const text of ['me://cleaker.me', 'ME://cleaker.me', 'Me://Cleaker.me/', 'nrp://cleaker.me']) {
  const r = ok(text);
  assert.equal(r.namespace, 'cleaker.me', text);
  assert.equal(r.path, '/', text);
}

// path
{
  const r = ok('me://b.test/netget');
  assert.equal(r.namespace, 'b.test');
  assert.equal(r.path, '/netget');
  assert.equal(ok('me://ana.cleaker.me/profile/photos/').path, '/profile/photos');
  assert.equal(ok('cleaker.me/netget').path, '/netget');
}

// @ surface: never part of the namespace; a host or origin names the transport
{
  const r = ok('me://cleaker.me/netget @ localhost');
  assert.equal(r.namespace, 'cleaker.me');
  assert.equal(r.path, '/netget');
  assert.equal(r.surface, 'localhost');
  assert.equal(r.transport, 'http://localhost');
  assert.equal(r.transportFrom, 'surface');
}
assert.equal(ok('cleaker.me @ localhost:8790').transport, 'http://localhost:8790');
assert.equal(ok('cleaker.me @ localhost:8790').namespace, 'cleaker.me');
assert.equal(ok('b.test @ "http://a.test"').transport, 'http://a.test');
assert.equal(ok('b.test @ http://a.test/some/page?x=1').transport, 'http://a.test');
assert.equal(ok('b.test @ a.test').transport, 'https://a.test');
assert.equal(ok('b.test @ a.test/users').surface, 'a.test/users');
assert.equal(ok('localhost @ "file:///Users/me/page.html"').transport, null, 'a file is a place, not a door');
assert.equal(ok('localhost @ "file:///Users/me/page.html"').surface, 'file:///Users/me/page.html');

// a port is the door: the namespace stays port-free
{
  const r = ok('me://localhost:6016');
  assert.equal(r.namespace, 'localhost');
  assert.equal(r.transport, 'http://localhost:6016');
  assert.equal(r.transportFrom, 'port');
}
// a selector says which door
{
  const r = ok('me://cleaker.me[host:localhost]/x');
  assert.equal(r.namespace, 'cleaker.me');
  assert.equal(r.selector, 'host:localhost');
  assert.equal(r.path, '/x');
  assert.equal(r.transport, 'http://localhost');
  assert.equal(r.transportFrom, 'selector');
  // the selector wins over the surface
  assert.equal(ok('me://cleaker.me[host:localhost] @ a.test').transport, 'http://localhost');
}
// [..] with an @ inside it is not the surface operator
assert.equal(ok('me://cleaker.me[device:a @ b]').surface, null);

// refused, with a reason
for (const text of ['', '   ', 'me://', 'ME://  ', 'nrp://', '?', 'me://?', 'cleaker .me', 'me://cleaker me/x', 'me://cleaker.me[host:x', 'me://cleaker.me]x[',
  'cleaker.me @', 'cleaker.me @ ', '@ localhost', 'https://cleaker.me', 'ana@cleaker.me', 'me://a..b', 'me://-x.test', 'cleaker.me @ bad host', 'cleaker.me @ "ht tp://x"',
  'cleaker.me:read/x']) {
  bad(text);
}
assert.match((bad('') as any).error, /address/);
assert.match((bad('me://') as any).error, /needs a namespace/);

// format: what the editor is prefilled with, and it reads back the same
assert.equal(formatNrpEdit({ namespace: 'cleaker.me' }), 'me://cleaker.me');
assert.equal(formatNrpEdit({ namespace: 'cleaker.me', path: '/' }), 'me://cleaker.me');
assert.equal(formatNrpEdit({ namespace: 'cleaker.me', path: 'netget' }), 'me://cleaker.me/netget');
assert.equal(formatNrpEdit({ namespace: 'cleaker.me', path: '/netget/', surface: 'localhost' }), 'me://cleaker.me/netget @ localhost');
assert.equal(formatNrpEdit({ namespace: 'b.test', surface: 'http://a.test' }), 'me://b.test @ "http://a.test"');
assert.equal(formatNrpEdit({ namespace: 'cleaker.me', selector: 'host:localhost', path: '/x' }), 'me://cleaker.me[host:localhost]/x');
for (const text of ['me://cleaker.me', 'me://b.test/netget', 'me://cleaker.me/netget @ localhost', 'me://b.test @ "http://a.test"', 'me://cleaker.me[host:localhost]/x', 'me://localhost:6016/a']) {
  const r = ok(text);
  assert.equal(r.canonical, text, 'canonical of ' + text);
  const again = ok(r.canonical);
  assert.deepEqual({ ...again }, { ...r }, 'round trip of ' + text);
}

console.log('nrpEdit: ok');
