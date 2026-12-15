// GRO-45: one local namespace. A page on this machine reads the monad on this machine, the namespace is what that monad
// answers, the address draws one namespace, the status is green from the monad's own checks, and ws:// is allowed for
// the page's own loopback door only. cleaker.me and every non-loopback page: unchanged (the existing tests pin that).
import assert from 'node:assert/strict';
import { isLoopbackHostname, isLoopbackOrigin, nrpEndpointFor } from '../src/react/loopback';
import { namespaceAddress, loopbackDoor } from '../src/react/namespaceAddress';
import { pickRootTransport, bindingFactsAfter, NO_ROOT_BINDING } from '../src/react/session/verifiedCleakerRoot';
import { positionExpression, isBoundToPage, cardNamespace, shownNamespace } from '../src/react/positionExpression';
import { connectionStatusOf } from '../src/gui/All.This/Cleaker/connectionStatus';
import { splitTypedNamespace } from '../src/gui/All.This/Cleaker/signedRequest';

// 1. loopback, strictly
for (const h of ['localhost', 'LOCALHOST', 'localhost.', 'app.localhost', 'a.b.localhost', '127.0.0.1', '127.255.0.9', '::1', '[::1]']) assert.equal(isLoopbackHostname(h), true, h);
for (const h of ['', 'localhost.evil.com', '127.0.0.1.evil.com', 'evil-localhost', 'xlocalhost', '127.1', '0x7f.0.0.1', '127.0.0.256', '127.00.0.1', '128.0.0.1', '10.0.0.1', 'cleaker.me', 'jabellae.cleaker.me', '-x.localhost', '.localhost']) assert.equal(isLoopbackHostname(h), false, h);
assert.equal(isLoopbackOrigin('http://127.0.0.1:8790'), true);
assert.equal(isLoopbackOrigin('https://localhost'), true);
assert.equal(isLoopbackOrigin('http://user:pw@localhost'), false, 'credentials in the origin are not a door');
assert.equal(isLoopbackOrigin('file:///x'), false);
assert.equal(isLoopbackOrigin('ws://127.0.0.1'), false);
assert.equal(isLoopbackOrigin('https://cleaker.me'), false);
assert.equal(isLoopbackOrigin('not a url'), false);

// 2. NRP: ws:// only for the page's own loopback door
const loc = (u: string) => { const x = new URL(u); return { protocol: x.protocol, host: x.host, hostname: x.hostname }; };
assert.equal(nrpEndpointFor(loc('http://127.0.0.1:8790/.me')), 'ws://127.0.0.1:8790/nrp');
assert.equal(nrpEndpointFor(loc('http://localhost:5176/')), 'ws://localhost:5176/nrp');
assert.equal(nrpEndpointFor(loc('https://localhost/')), 'wss://localhost/nrp', 'an https page never opens a plain socket');
assert.equal(nrpEndpointFor(loc('https://cleaker.me/')), 'wss://cleaker.me/nrp', 'cleaker.me unchanged');
assert.equal(nrpEndpointFor(loc('http://localhost.evil.com:8080/')), 'wss://localhost.evil.com/nrp', 'spoofed name: wss, no port');
assert.equal(nrpEndpointFor(loc('http://127.0.0.1.evil.com/')), 'wss://127.0.0.1.evil.com/nrp');
assert.equal(nrpEndpointFor(loc('http://127.0.0.1:8790/'), 'cleaker.me'), 'wss://cleaker.me/nrp', 'a remote name is never local');
assert.equal(nrpEndpointFor(loc('http://127.0.0.1:8790/'), 'localhost'), 'wss://localhost/nrp', 'a NAME is never local, only the page');

// 3. the door of a page on this machine
assert.equal(loopbackDoor({ namespaceOrigin: 'https://cleaker.me', transport: 'http://127.0.0.1:8790', pageOrigin: 'http://127.0.0.1:8790' }), 'http://127.0.0.1:8790', 'old preview link: ?ns=cleaker.me does not override the local monad');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://localhost', pageOrigin: 'http://127.0.0.1:8790' }), 'http://127.0.0.1:8790', 'no link: the page itself');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://localhost', transport: 'http://127.0.0.1:18322/', pageOrigin: 'http://localhost:5176' }), 'http://127.0.0.1:18322', 'a monad on another loopback port');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://localhost', transport: 'http://127.0.0.1:18322/x', pageOrigin: 'http://localhost:5176' }), '', 'a loopback transport with a path is a gateway mount: left whole to the caller');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://localhost', transport: 'http://localhost/apps/netget', pageOrigin: 'http://localhost' }), '', 'netget at localhost: the /apps/netget mount is kept (claims must not hit the static root)');
assert.equal(loopbackDoor({ namespaceOrigin: 'https://cleaker.me', pageOrigin: 'http://localhost:6016' }), '', 'a declared remote namespace with no transport is an explicit choice');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://a.test', transport: 'http://a.test', pageOrigin: 'http://127.0.0.1:5555' }), '', 'a non-loopback transport is an explicit choice');
assert.equal(loopbackDoor({ namespaceOrigin: 'https://cleaker.me', transport: 'http://127.0.0.1:8790', pageOrigin: 'https://cleaker.me' }), '', 'on cleaker.me nothing changes, even with a loopback transport');
assert.equal(loopbackDoor({ namespaceOrigin: 'http://localhost', pageOrigin: 'http://localhost.evil.com' }), '', 'spoofed host');
// namespaceAddress itself is untouched (its own test pins it)
assert.equal(namespaceAddress({ namespaceOrigin: 'https://cleaker.me', pageOrigin: 'http://localhost:6016' }), 'https://cleaker.me');

// 4. pickRootTransport: a loopback page reading a loopback endpoint asks it, expecting no name
assert.deepEqual(pickRootTransport({ label: '127.0.0.1', resolvedEndpoint: 'http://127.0.0.1:8790', page: { origin: 'http://127.0.0.1:8790', hostname: '127.0.0.1' } }), { label: '127.0.0.1', cleakerEndpoint: 'http://127.0.0.1:8790' });
assert.deepEqual(pickRootTransport({ label: '127.0.0.1', resolvedEndpoint: 'http://127.0.0.1:18322/', page: { origin: 'http://localhost:5176', hostname: 'localhost' } }), { label: '127.0.0.1', cleakerEndpoint: 'http://127.0.0.1:18322' });
assert.deepEqual(pickRootTransport({ label: 'cleaker.me', resolvedEndpoint: 'https://cleaker.me', page: { origin: 'http://localhost:6016', hostname: 'localhost' } }), { label: 'cleaker.me', cleakerEndpoint: 'https://cleaker.me' }, 'cleaker.me from localhost unchanged');
assert.deepEqual(pickRootTransport({ label: 'cleaker.me', resolvedEndpoint: 'https://cleaker.me', page: { origin: 'https://jabellae.cleaker.me', hostname: 'jabellae.cleaker.me' } }), { label: 'cleaker.me', cleakerEndpoint: 'https://jabellae.cleaker.me', expectNamespace: 'cleaker.me' }, 'a door of cleaker.me unchanged');

// 5. the namespace is what the local monad answers; sign-in completes under it
const facts = bindingFactsAfter(NO_ROOT_BINDING, { label: '127.0.0.1', ok: true, answeredNamespace: 'suis-macbook-air.local' });
const root = { status: 'confirmed', cleakerEndpoint: 'http://127.0.0.1:8790', ...facts };
const card = cardNamespace({ root, address: '127.0.0.1', source: 'address' });
assert.deepEqual(card, { namespace: 'suis-macbook-air.local', ready: true, from: 'answered' });
assert.equal(cardNamespace({ root: { ...root, status: 'checking' }, address: '127.0.0.1', source: 'address' }).ready, false, 'nothing is signed for before the monad answers');
assert.equal(splitTypedNamespace('jabellae', card.namespace).fullNamespace, 'jabellae.suis-macbook-air.local');
assert.equal(shownNamespace({ root, guess: '127.0.0.1', guessIsProvisional: true }), 'suis-macbook-air.local');

// 6. the address: one namespace, no @ surface, at the bound local door
const page = (u: string) => { const x = new URL(u); return { protocol: x.protocol, host: x.host, origin: x.origin, pathname: x.pathname, search: x.search, hash: x.hash }; };
const signedIn = positionExpression({ namespace: 'jabellae.suis-macbook-air.local', path: '/wallet', page: page('http://127.0.0.1:8790/.me/wallet?x=1'), root });
assert.equal(signedIn.bound, true);
assert.equal(signedIn.compact, 'jabellae.suis-macbook-air.local/wallet');
assert.doesNotMatch(signedIn.compact, /@/);
assert.match(signedIn.full, /@ .*127\.0\.0\.1:8790/, 'the transport stays in the full form (hover / copy)');
assert.equal(positionExpression({ namespace: 'suis-macbook-air.local', page: page('http://127.0.0.1:8790/.me'), root }).compact, 'suis-macbook-air.local');
assert.equal(isBoundToPage({ namespace: 'jabellae.suis-macbook-air.local', pageOrigin: 'http://127.0.0.1:8790', root }), true);
// not bound -> the surface is still written (another namespace, an unconfirmed root, another port)
assert.match(positionExpression({ namespace: 'jabellae.cleaker.me', page: page('http://127.0.0.1:8790/.me'), root }).compact, /@ 127\.0\.0\.1:8790/);
assert.match(positionExpression({ namespace: 'jabellae.suis-macbook-air.local', page: page('http://127.0.0.1:8790/.me'), root: { ...root, status: 'checking' } }).compact, /@/);
assert.match(positionExpression({ namespace: 'jabellae.suis-macbook-air.local', page: page('http://localhost:5176/'), root }).compact, /@ localhost:5176/, 'monad on another port: not this page');
// a namespace that IS the loopback host keeps the existing rule
const lh = { status: 'confirmed', cleakerEndpoint: 'http://localhost:6006', ...bindingFactsAfter(NO_ROOT_BINDING, { label: 'localhost', ok: true, answeredNamespace: 'localhost' }) };
assert.equal(positionExpression({ namespace: 'localhost', page: page('http://localhost:6006/users#keys'), root: lh }).compact, 'localhost/users#keys');

// 7. status: green from the monad's own checks on a loopback door, channel not required there
const base = { attempting: false, remoteRoot: null, door: { off: false, checking: false, monad: 'up' as const }, channelState: 'error' as const, sharedRootStatus: 'confirmed' as const };
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true }), 'confirmed', 'no /nrp: still green');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, channelState: 'connected' }), 'confirmed');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, sharedRootStatus: 'checking' }), 'checking');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, sharedRootStatus: 'error' }), 'error');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, door: { off: false, checking: false, monad: 'error' } }), 'error');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, door: { off: true, checking: false, monad: 'off' } }), 'off');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, door: { off: false, checking: true, monad: 'checking' } }), 'checking');
// everywhere else unchanged: the channel decides
assert.equal(connectionStatusOf({ ...base }), 'error', 'not loopback: the local root still needs its channel');
assert.equal(connectionStatusOf({ ...base, channelState: 'connected' }), 'confirmed');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, remoteRoot: 'cleaker.me' }), 'error', 'another host is answered by its channel alone');
assert.equal(connectionStatusOf({ ...base, loopbackDoor: true, remoteRoot: 'cleaker.me', channelState: 'connected' }), 'confirmed');
assert.equal(connectionStatusOf({ ...base, attempting: true, loopbackDoor: true }), 'checking');

console.log('localNamespace: ok');
