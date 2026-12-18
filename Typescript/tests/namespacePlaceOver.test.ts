import assert from 'node:assert/strict';
import { namespacePlaceOver, isPrivatePlace, namespaceTabHref } from '../src/react/session/namespacePlace';

// Case 2: a site over the namespace. The site's routes stay the browser's; the namespace's places open over the page.
const site = ['/netget', '/netget/namespaces'];
assert.equal(namespacePlaceOver(site, '/netget'), null, "the site's own page");
assert.equal(namespacePlaceOver(site, '/netget/namespaces'), null);
assert.equal(namespacePlaceOver(site, '/netget/namespaces/cleaker.me'), null, 'under a site route');
assert.equal(namespacePlaceOver(site, '/netget/'), null, 'a trailing slash');
assert.equal(namespacePlaceOver(site, '/netgetx'), '/netgetx', 'a label boundary, not a prefix of characters');
assert.equal(namespacePlaceOver(site, '/keys'), '/keys', "the namespace's keys, over the page");
assert.equal(namespacePlaceOver(site, '/.me'), '/.me');
assert.equal(namespacePlaceOver(site, '/wallet#send'), '/wallet#send', 'query and fragment kept');
assert.equal(namespacePlaceOver(site, '/'), '/', "the namespace's root (its landing), over the page");
assert.equal(namespacePlaceOver(site, '/#x'), '/#x');
// a site that declares its own home keeps `/`
assert.equal(namespacePlaceOver(['/', '/docs'], '/'), null);
assert.equal(namespacePlaceOver(['/', '/docs'], '/keys'), '/keys', "a site's `/` does not swallow every path");
console.log('namespacePlaceOver: ok');

// The identity's own pages never open in a site's page: they go to the namespace's own tab (App-Keys-And-Personas §9, S1).
const own = ['/.me', '/keychain', '/wallet', '/profile', '/contacts', '/chains'];
for (const to of ['/.me', '/keychain', '/keychain#keys', '/wallet', '/wallet/send?x=1', '/profile/', '/chains/a']) {
  assert.equal(isPrivatePlace(own, to), true, to);
}
for (const to of ['/', '/users', '/netget', '/.mex', '/walletx', '/keys']) assert.equal(isPrivatePlace(own, to), false, to);

assert.equal(namespaceTabHref({ root: 'localhost', to: '/keychain#keys' }), 'https://localhost/keychain#keys', "the root's own origin");
assert.equal(namespaceTabHref({ root: 'Cleaker.me', to: '.me' }), 'https://cleaker.me/.me');
assert.equal(namespaceTabHref({ root: 'cleaker.me', origin: 'http://127.0.0.1:8790/', to: '/wallet' }), 'http://127.0.0.1:8790/wallet', 'a named origin wins');
assert.equal(namespaceTabHref({ root: '', to: '/.me' }), null, 'no root, nothing to open');
assert.equal(namespaceTabHref({ root: 'evil.com/x?', to: '/.me' }), null, 'only a host name');
assert.equal(namespaceTabHref({ root: 'a b', to: '/.me' }), null);
console.log('namespaceTab: ok');
