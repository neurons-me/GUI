// identityConnect.ts: the bare landing's QR.me in namespace mode, pure. Who would be connected (the context), what a
// gesture does (connect / open / close / wait / ignore), and the standing as the card draws it. No DOM, no network.
// The same component in a real browser: tests/integration/identityConnect.browser.test.mjs.
import assert from 'node:assert/strict';
import { identityConnectContext, identityGesture, isIdentityLabel, sameIdentityContext, standingView } from '../src/react/session/identityConnect';

// 1. the context: identity under the root the card shows, never doubled, never anything but public names
{
  assert.deepEqual({ ...identityConnectContext('suign', 'localhost') }, { root: 'localhost', identity: 'suign', namespace: 'suign.localhost' });
  assert.deepEqual({ ...identityConnectContext('  Suign.LocalHost ', 'localhost') }, { root: 'localhost', identity: 'suign', namespace: 'suign.localhost' }, 'typed with the root: not doubled, lowercased');
  assert.deepEqual({ ...identityConnectContext('', 'localhost') }, { root: 'localhost', identity: '', namespace: 'localhost' }, 'nothing typed: the root alone');
  assert.deepEqual({ ...identityConnectContext('localhost', 'localhost') }, { root: 'localhost', identity: '', namespace: 'localhost' }, 'the root typed is not an identity');
  assert.deepEqual({ ...identityConnectContext('ana', 'cleaker.me') }, { root: 'cleaker.me', identity: 'ana', namespace: 'ana.cleaker.me' });
  assert.deepEqual({ ...identityConnectContext('ana', '') }, { root: '', identity: 'ana', namespace: 'ana' });
  assert.ok(Object.isFrozen(identityConnectContext('a', 'b')));
  assert.equal(isIdentityLabel('suign'), true);
  assert.equal(isIdentityLabel('su.ign'), false);
  assert.equal(isIdentityLabel('-x'), false);
  assert.equal(sameIdentityContext(identityConnectContext('a', 'r'), identityConnectContext('A', 'r')), true);
  assert.equal(sameIdentityContext(identityConnectContext('a', 'r'), identityConnectContext('b', 'r')), false);
  assert.equal(sameIdentityContext(null, identityConnectContext('a', 'r')), false);
}

// 2. gestures
{
  const typed = identityConnectContext('suign', 'localhost');
  const empty = identityConnectContext('', 'localhost');
  const g = (o: Partial<Parameters<typeof identityGesture>[0]>) => identityGesture({ gesture: 'qr', fieldOpen: false, hasField: true, context: typed, ...o });
  assert.equal(g({}), 'open', 'the first press on the QR only opens the field, even with a name pre-filled');
  assert.equal(g({ fieldOpen: true }), 'connect', 'field open + a name: connect');
  assert.equal(g({ fieldOpen: true, context: empty }), 'close', 'field open + nothing typed: fold it');
  assert.equal(g({ gesture: 'submit', fieldOpen: true }), 'connect');
  assert.equal(g({ gesture: 'submit', fieldOpen: true, context: empty }), 'ignore', 'an empty submit connects nothing');
  assert.equal(g({ gesture: 'submit', busy: true }), 'wait', 'the caller\'s flow is running');
  assert.equal(g({ fieldOpen: true, busy: true }), 'wait');
  assert.equal(g({ hasField: false, context: empty }), 'connect', 'no field: the QR itself asks the agent');
  // the page's address alone is a draft: nothing is connected under it
  assert.equal(g({ fieldOpen: true, ready: false }), 'ignore');
  assert.equal(g({ gesture: 'submit', fieldOpen: true, ready: false }), 'ignore');
  assert.equal(g({ hasField: false, ready: false }), 'ignore');
  assert.equal(g({ ready: false }), 'open', 'the field still opens');
  assert.equal(g({ gesture: 'submit', fieldOpen: true, context: identityConnectContext('suign', '') }), 'ignore', 'no root: nothing to connect under');
}

// 3. the standing
{
  assert.equal(standingView(null), null);
  assert.equal(standingView({}), null, 'nothing to say: nothing drawn');
  assert.equal(standingView({ line: '  ', error: '' }), null);
  const onClick = () => {};
  const v = standingView({ line: 'suign.localhost @ 127.0.0.1', text: 'owner of this gateway', progress: 'Connecting…', action: { label: 'Check my standing', onClick } })!;
  assert.equal(v.line, 'suign.localhost @ 127.0.0.1');
  assert.equal(v.text, 'owner of this gateway');
  assert.deepEqual(v.status, { kind: 'progress', message: 'Connecting…' });
  assert.equal(v.action?.label, 'Check my standing');
  assert.equal(v.action?.disabled, false);
  assert.equal(v.action?.onClick, onClick);
  const e = standingView({ progress: 'Connecting…', error: 'That install code was not accepted.' })!;
  assert.deepEqual(e.status, { kind: 'error', message: 'That install code was not accepted.' }, 'the error wins over the progress');
  assert.equal(standingView({ action: { label: 'Go', onClick } }, true)!.action?.disabled, true, 'busy: the next step waits');
  assert.equal(standingView({ action: { label: '', onClick } }), null, 'an action without words is not drawn');
  assert.equal(standingView({ children: 'install code field' })!.hasChildren, true);
  assert.equal(standingView({ children: false }), null);
}

console.log('identityConnect: ok');
