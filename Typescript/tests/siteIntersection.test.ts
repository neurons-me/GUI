import assert from 'node:assert/strict';
import { INTERSECTION_ENTRIES, INTERSECTION_INITIAL, chosenValue, givenAsks, intersectionNext, isGrantableValue, neverAskable, pendingAsks, readForShare } from '../src/react/session/siteIntersection';

// the intersection never carries the home's entries
const ids = INTERSECTION_ENTRIES.map((e) => e.id as string);
for (const home of ['keys', 'wallet', 'profile', 'contacts', 'chains']) assert.ok(!ids.includes(home), home + ' is not on a site');

// secrets are never askable
for (const p of ['keys', 'keys.facebook', 'wallet.ethereum', '_.notes', 'profile._private', '~', 'secret', 'profile.seed', 'auth.password', 'x.passphrase', 'privateKey', 'a b', '']) {
  assert.ok(neverAskable(p), p + ' must be refused');
}
for (const p of ['profile.name', 'profile.email', 'contacts.ana', 'profile.theme.id']) assert.equal(neverAskable(p), null, p + ' is askable');

// ask -> grant -> take back
let s = intersectionNext(INTERSECTION_INITIAL, { type: 'ask', path: 'profile.name', why: 'to show your name' });
assert.equal(pendingAsks(s).length, 1);
// the same pending ask is not added twice
assert.equal(intersectionNext(s, { type: 'ask', path: 'profile.name', why: 'again' }), s);
const id = s.asks[0].id;
s = intersectionNext(s, { type: 'grant', id, value: 'Jorge' });
assert.equal(pendingAsks(s).length, 0);
assert.deepEqual(givenAsks(s).map((a) => [a.path, a.value]), [['profile.name', 'Jorge']]);
// a granted ask is not denied afterwards
assert.equal(intersectionNext(s, { type: 'deny', id }), s);
s = intersectionNext(s, { type: 'takeBack', id });
assert.equal(givenAsks(s).length, 0);
assert.equal(s.asks[0].value, undefined, 'taking back drops the value');

// deny
let d = intersectionNext(INTERSECTION_INITIAL, { type: 'ask', path: 'profile.email', why: 'to write to you' });
d = intersectionNext(d, { type: 'deny', id: d.asks[0].id });
assert.equal(d.asks[0].status, 'denied');
assert.equal(d.asks[0].value, undefined);

// a grant without a value is not a grant (a failed read never becomes granted: true)
let g = intersectionNext(INTERSECTION_INITIAL, { type: 'ask', path: 'profile.name', why: 'x' });
for (const v of [undefined, null, '', '   ']) assert.equal(intersectionNext(g, { type: 'grant', id: g.asks[0].id, value: v }), g, 'empty grant refused: ' + JSON.stringify(v));

// reset: signing out or another namespace leaves nothing of the last one (pending, given, denied)
let r = intersectionNext(INTERSECTION_INITIAL, { type: 'ask', path: 'profile.name', why: 'x' });
r = intersectionNext(r, { type: 'grant', id: r.asks[0].id, value: 'Ana' });
r = intersectionNext(r, { type: 'ask', path: 'profile.email', why: 'y' });
const cleared = intersectionNext(r, { type: 'reset' });
assert.equal(cleared.asks.length, 0);
assert.equal(givenAsks(cleared).length, 0);
assert.equal(pendingAsks(cleared).length, 0);
assert.equal(intersectionNext(INTERSECTION_INITIAL, { type: 'reset' }), INTERSECTION_INITIAL, 'reset of nothing is a no-op');

// readForShare never throws and never turns a failure into a value
const run = async () => {
  assert.deepEqual(await readForShare(null, 'profile.name'), { kind: 'failed', reason: 'this page cannot read your namespace' });
  assert.equal((await readForShare(async () => { throw new Error('network down'); }, 'profile.name')).kind, 'failed');
  assert.deepEqual(await readForShare(async () => undefined, 'profile.name'), { kind: 'missing' });
  // readConfirmed's convention: null = not disclosed (closed), never "absent"
  assert.deepEqual(await readForShare(async () => null, 'profile.name'), { kind: 'closed' });
  // readDisclosed's answer keeps the disclosure
  assert.deepEqual(await readForShare(async () => ({ disclosure: 'closed', value: 'leak?' }), 'profile.name'), { kind: 'closed' });
  assert.equal((await readForShare(async () => ({ disclosure: null, value: null }), 'profile.name')).kind, 'failed', 'no disclosure said: not knowing');
  assert.deepEqual(await readForShare(async () => ({ disclosure: 'public', value: null }), 'profile.name'), { kind: 'missing' });
  // blank is nothing, on every way in
  assert.deepEqual(await readForShare(async () => '   ', 'profile.name'), { kind: 'missing' });
  assert.deepEqual(await readForShare(async () => ({ disclosure: 'public', value: ' \t ' }), 'profile.name'), { kind: 'missing' });
  assert.deepEqual(await readForShare(async () => ({ disclosure: 'closed', value: null }), 'profile.name'), { kind: 'closed' });
  assert.deepEqual(await readForShare(async () => ({ disclosure: 'public', value: 'Ana' }), 'profile.name'), { kind: 'value', value: 'Ana' });
  assert.deepEqual(await readForShare(async () => 'Ana', 'profile.name'), { kind: 'value', value: 'Ana' });
  assert.equal((await readForShare(async () => ({ a: 1 }), 'profile.name')).kind, 'failed', 'a subtree is not one value');

  // which value: the namespace's own only when it was read; another one only when typed
  assert.deepEqual(chosenValue('own', { kind: 'value', value: 'Ana' }, ''), { ok: true, value: 'Ana' });
  for (const read of [{ kind: 'missing' } as const, { kind: 'closed' } as const, { kind: 'failed', reason: 'x' } as const, null]) {
    assert.equal(chosenValue('own', read, 'typed').ok, false, 'own value refused for ' + JSON.stringify(read));
  }
  assert.deepEqual(chosenValue('other', { kind: 'failed', reason: 'x' }, '  Anita  '), { ok: true, value: 'Anita' });
  assert.equal(chosenValue('other', null, '   ').ok, false);
  assert.equal(chosenValue(null, { kind: 'value', value: 'Ana' }, 'x').ok, false, 'nothing chosen, nothing shared');
  // one grant test for the reducer and the answer to the site
  for (const v of ['', '   ', '\n', null, undefined, {}, []]) assert.equal(isGrantableValue(v), false, JSON.stringify(v));
  for (const v of ['Ana', ' Ana ', 0, false]) assert.equal(isGrantableValue(v), true, JSON.stringify(v));

  // the chooser's first render reads nothing and shows no name (server render: effects do not run here, so the
  // "no read until you choose" guarantee itself is checked in the browser, by watching the network)
  const React = await import('react');
  const { renderToString } = await import('react-dom/server');
  const { ShareChooser } = await import('../src/react/session/SiteIntersectionPanes');
  let reads = 0;
  const html = renderToString(React.createElement(ShareChooser, { path: 'profile.name', readOwn: async () => { reads += 1; return 'Ana'; }, onShare: () => {}, onDeny: () => {} }));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(reads, 0, 'no read before the person chooses');
  assert.ok(!html.includes('Ana'), 'the name is not on the page');
  console.log('siteIntersection: ok');
};
void run();
