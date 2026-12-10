// GUI.Address's data (addressLevels.ts): parts of a route, the declared routes beside each part, the root's links.
import assert from 'node:assert/strict';
import { routeParts, routeLevel, linksLevel } from '../src/gui/Layout/Position/addressLevels';

// parts: every level but the last is a link to itself
assert.deepEqual(routeParts('/GUI/themes'), [{ text: 'GUI', href: '/GUI' }, { text: 'themes' }]);
assert.deepEqual(routeParts('/'), []);
// a fragment is a place inside the page: its own part (drawn after "#"); the page before it links to the page's top
assert.deepEqual(routeParts('/keychain', '#twitch'), [{ text: 'keychain', href: '/keychain' }, { text: 'twitch', fragment: true }]);
assert.deepEqual(routeParts('/', '#top'), [{ text: 'top', fragment: true }]);
assert.deepEqual(routeParts('/a', '#'), [{ text: 'a' }]);
assert.deepEqual(routeParts('/a', '#b%20c'), [{ text: 'a', href: '/a' }, { text: 'b c', fragment: true }]);
// the page's level is the same with or without a fragment after it; the fragment has no route level
assert.deepEqual(routeLevel([{ route: '/keychain' }, { route: '/users' }], '/keychain', 0)!.map((x) => !!x.current), [true, false]);
assert.equal(routeLevel([{ route: '/keychain' }, { route: '/users' }], '/keychain', 1), null);

const routes = [
  { route: '/users', label: 'Users' }, { route: '/keychain' }, { route: '/GUI', label: 'GUI' },
  { route: '/GUI/themes', label: 'Themes' }, { route: '/GUI/layout', label: 'Layout' }, { route: '/users' },
];
// beside /users: the top-level routes, current marked, no duplicates
const top = routeLevel(routes, '/users', 0)!;
assert.deepEqual(top.map((x) => [x.text, x.href, !!x.current]), [['Users', '/users', true], ['keychain', '/keychain', false], ['GUI', '/GUI', false]]);
// a nested level lists its own siblings only
assert.deepEqual(routeLevel(routes, '/GUI/themes', 1)!.map((x) => x.text), ['Themes', 'Layout']);
// an undeclared part has no level (no ▾); a level of one has nothing beside it
assert.equal(routeLevel(routes, '/nowhere', 0), null);
assert.equal(routeLevel([{ route: '/only' }], '/only', 0), null);
assert.equal(routeLevel(routes, '/users', 3), null);

// the root's level: the open links, one per namespace + transport, the selected one marked; selecting navigates nowhere
const picked: unknown[] = [];
const links = [
  { id: 'a', semanticNamespace: 'cleaker.me', transportOrigin: 'https://cleaker.me' },
  { id: 'b', semanticNamespace: 'ana.cleaker.me', transportOrigin: 'https://cleaker.me' },
  { id: 'c', semanticNamespace: 'other.test', transportOrigin: 'https://other.test/' },
  { id: 'd', semanticNamespace: null, transportOrigin: 'https://x.test' },
  { id: 'e', semanticNamespace: 'cleaker.me', transportOrigin: 'https://cleaker.me' },
];
const lv = linksLevel(links, 'b', (t) => picked.push(t), 'https://cleaker.me')!;
assert.deepEqual(lv.map((x) => [x.text, !!x.current]), [['cleaker.me', false], ['ana.cleaker.me', true], ['other.test', false]]);
lv[0].onSelect!();
lv[2].onSelect!();
assert.deepEqual(picked, [{ namespace: 'cleaker.me' }, { namespace: 'other.test', transport: 'https://other.test' }]);
assert.equal(lv[2].title, 'other.test @ https://other.test');
// one link: nothing to switch to, no ▾
assert.equal(linksLevel(links.slice(0, 1), 'a', () => {}, 'https://cleaker.me'), null);

console.log('addressLevels: ok');
