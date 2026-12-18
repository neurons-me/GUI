// .GUI's three axes (Address-Design.md, section 11): Address = ancestors, LeftBar = siblings (1:1 with the active part's
// ▾), Content = children. Both sibling surfaces read ONE source: levelSiblings over the site's declared routes.
import assert from 'node:assert/strict';
import { routeParts, routeLevel, levelSiblings, activeLevelIndex, routeLeftBarElements, resolveRoutePath } from '../src/gui/Layout/Position/addressLevels';

const routes = [
  { route: '/business', label: 'Business', icon: 'business', also: ['/business-solutions'] },
  { route: '/business/data', label: 'Data Foundation', icon: 'analytics' },
  { route: '/business/ai', label: 'AI Integration', icon: 'smart_toy' },
  { route: '/business/system-development', label: 'System Architecture', icon: 'build' },
  { route: '/business/cyber-security', label: 'Cyber Security', icon: 'security' },
  { route: '/business/marketing', label: 'Marketing', icon: 'campaign' },
  { route: '/business/branding', label: 'Branding', icon: 'brush' },
  // /open-source has no page of its own: the branch sits at level 1 and leads to its first page
  { route: '/open-source', label: 'Roadmap', icon: 'map', href: '/open-source/roadmap' },
  { route: '/open-source/roadmap', label: 'Roadmap', icon: 'map' },
];
const CHILDREN = ['/business/data', '/business/ai', '/business/system-development', '/business/cyber-security', '/business/marketing', '/business/branding'];

// the parity: the LeftBar is exactly the active part's ▾ (when the level has something beside it)
const parity = (path: string) => {
  const at = activeLevelIndex(routes, path);
  const menu = routeLevel(routes, path, at);
  const rail = routeLeftBarElements(routes, path);
  assert.ok(menu, path + ': the active part has a ▾');
  assert.deepEqual(rail.map((e) => [e.props.label, e.props.to, e.props.active]), menu!.map((x) => [x.text, x.href, !!x.current]), path + ': LeftBar === ▾');
  return { at, rail };
};

// /business: level 1 siblings only (Business, Roadmap); the six children are the Content's, never the rail's
{
  const { at, rail } = parity('/business');
  assert.equal(at, 0);
  assert.deepEqual(rail.map((e) => [e.props.label, e.props.to, e.props.active]), [['Business', '/business', true], ['Roadmap', '/open-source/roadmap', false]]);
  assert.ok(rail.every((e) => !CHILDREN.includes(e.props.to!)));
  assert.equal(rail[0].props.icon, 'business');
}

// /business/data: the six siblings only; no /business parent (it is the Address's), no /open-source uncle
{
  const { at, rail } = parity('/business/data');
  assert.equal(at, 1);
  assert.deepEqual(rail.map((e) => e.props.to), CHILDREN);
  assert.deepEqual(rail.filter((e) => e.props.active).map((e) => e.props.to), ['/business/data']);
  assert.ok(!rail.some((e) => e.props.to === '/business' || e.props.to === '/open-source/roadmap'));
  // up: the parent is a link in the Address
  assert.deepEqual(routeParts('/business/data', '', routes), [{ text: 'business', href: '/business' }, { text: 'data' }]);
  // every one of the six has the same rail
  for (const c of CHILDREN) assert.deepEqual(routeLeftBarElements(routes, c).map((e) => e.props.to), CHILDREN);
}

// /open-source/roadmap: the page is a level of one -- its ▾ is absent (nothing to choose) and the rail is the page alone,
// the same set; the branch above it lists the level-1 siblings in its own ▾, the branch part links to its landing
{
  assert.equal(activeLevelIndex(routes, '/open-source/roadmap'), 1);
  assert.equal(routeLevel(routes, '/open-source/roadmap', 1), null);
  const own = levelSiblings(routes, '/open-source/roadmap')!;
  const rail = routeLeftBarElements(routes, '/open-source/roadmap');
  assert.deepEqual(rail.map((e) => [e.props.label, e.props.to, e.props.active]), own.map((x) => [x.text, x.href, x.current]));
  assert.deepEqual(rail.map((e) => [e.props.label, e.props.to, e.props.active]), [['Roadmap', '/open-source/roadmap', true]]);
  assert.deepEqual(routeLevel(routes, '/open-source/roadmap', 0)!.map((x) => [x.text, x.href, !!x.current]), [['Business', '/business', false], ['Roadmap', '/open-source/roadmap', true]]);
  assert.deepEqual(routeParts('/open-source/roadmap', '', routes), [{ text: 'open-source', href: '/open-source/roadmap' }, { text: 'roadmap' }]);
}

// an alias IS its page: same parts, same levels, same rail
{
  assert.equal(resolveRoutePath(routes, '/business-solutions'), '/business');
  assert.equal(resolveRoutePath(routes, '/business-solutions/'), '/business');
  assert.deepEqual(routeParts('/business-solutions', '', routes), [{ text: 'business' }]);
  assert.deepEqual(routeLevel(routes, '/business-solutions', 0), routeLevel(routes, '/business', 0));
  assert.deepEqual(routeLeftBarElements(routes, '/business-solutions'), routeLeftBarElements(routes, '/business'));
}

// the root and undeclared paths: no level, no rail; an undeclared page under a declared one keeps the declared level
assert.deepEqual(routeLeftBarElements(routes, '/'), []);
assert.deepEqual(routeLeftBarElements(routes, '/nowhere'), []);
assert.equal(activeLevelIndex(routes, '/business/unknown'), 0);
// without a router: onClick instead of to; node ids from a prefix
{
  const went: string[] = [];
  const rail = routeLeftBarElements(routes, '/business', { onNavigate: (h) => went.push(h), nodeIdPrefix: 'site.bars.left' });
  assert.equal(rail[1].props.to, undefined);
  rail[1].props.onClick!();
  assert.deepEqual(went, ['/open-source/roadmap']);
  assert.equal(rail[1].props['data-gui-node-id'], 'site.bars.left.open-source');
}

console.log('addressSiblings: ok');

// GRO-39: the namespace view's ONE table (namespaceRoutes.ts): the identity's pages, the .GUI branch and the document's
// pages, read by GUI.Address's ▾, the docked QR's capsule and the LeftBar through the same levelSiblings.
import { namespaceDeclaredRoutes, qrCapsuleLevel, guiNodeOf, identityChildren } from '../src/react/session/namespaceRoutes';
{
  const PERSONAL = [
    { id: 'keys', label: 'Keys', to: '/keychain', icon: 'key' },
    { id: 'wallet', label: 'Wallet', to: '/wallet', icon: 'account_balance_wallet' },
    { id: 'profile', label: 'Profile', to: '/profile', icon: 'person' },
    { id: 'contacts', label: 'Contacts', to: '/contacts', icon: 'contacts' },
  ];
  const GUI = [{ id: 'position', label: 'Position', icon: 'picture_in_picture_alt' }, { id: 'themes', label: 'Themes', icon: 'palette' }];
  const doc = ['/.me', '/users', '/blockchain', '/keychain', '/wallet', '/profile', '/contacts', '/netget', '/keychain/claim', '/keychain/admin-sign', '/GUI', '/GUI/themes', '/GUI/layout']
    .map((route) => ({ route, label: route.split('/').pop() }));
  const ns = namespaceDeclaredRoutes(doc, PERSONAL, GUI);
  const four = ['Keys', 'Wallet', 'Profile', 'Contacts'];
  const view = (path: string, i?: number) => (levelSiblings(ns, path, i) ?? []).map((x) => [x.text, x.href, x.current]);
  // /wallet: the ▾ of wallet, the capsule and the LeftBar are the four identity pages, Wallet current -- no site pages, no .GUI
  for (const [path, label] of [['/keychain', 'Keys'], ['/wallet', 'Wallet'], ['/profile', 'Profile'], ['/contacts', 'Contacts']]) {
    const at = activeLevelIndex(ns, path);
    assert.equal(at, 0, path);
    const menu = routeLevel(ns, path, at)!;
    assert.deepEqual(menu.map((x) => x.text), four, path + ': ▾');
    assert.deepEqual(menu.filter((x) => x.current).map((x) => x.text), [label], path + ': ▾ current');
    const cap = qrCapsuleLevel(ns, path);
    assert.deepEqual(cap.siblings.map((x) => [x.text, x.href, x.current]), menu.map((x) => [x.text, x.href, !!x.current]), path + ': capsule === ▾');
    // GRO-42 (t180u): an identity page is a CHILD of the identity root: ← climbs back to /.me
    assert.equal(cap.up, '/.me');
    assert.deepEqual(routeLeftBarElements(ns, path).map((e) => [e.props.label, e.props.to, e.props.active]), menu.map((x) => [x.text, x.href, !!x.current]), path + ': LeftBar === ▾');
    assert.equal(cap.siblings[four.indexOf(label)].icon, PERSONAL[four.indexOf(label)].icon);
  }
  // /.gui/position, /.gui/themes: the level is [Position, Themes]; .gui is a branch (a level of one: no ▾) leading to position
  for (const node of ['position', 'themes']) {
    const path = '/.gui/' + node;
    assert.equal(activeLevelIndex(ns, path), 1, path);
    assert.deepEqual(view(path), [['Position', '/.gui/position', node === 'position'], ['Themes', '/.gui/themes', node === 'themes']]);
    assert.deepEqual(routeLevel(ns, path, 1)!.map((x) => [x.text, !!x.current]), [['Position', node === 'position'], ['Themes', node === 'themes']]);
    assert.equal(routeLevel(ns, path, 0), null, path + ': .gui draws no ▾');
    assert.deepEqual(routeParts(path, '', ns), [{ text: '.gui', href: '/.gui/position' }, { text: node }], path + ': up');
    const cap = qrCapsuleLevel(ns, path);
    assert.deepEqual(cap.siblings.map((x) => x.text), ['Position', 'Themes']);
    assert.equal(cap.up, '/.gui/position');
    assert.equal(guiNodeOf(path, GUI), node);
  }
  assert.equal(guiNodeOf('/.gui', GUI), 'position');
  assert.equal(guiNodeOf('/.gui/nope', GUI), null);
  assert.equal(guiNodeOf('/wallet', GUI), null);
  // the landing (identity root, GRO-42 t180u): no lateral pages -- Keys, Wallet, Profile, Contacts are its children,
  // drawn in the focus centre; nothing to climb
  // docked on the root (/ or /.me, nothing in the middle): the rail carries the root's CHILDREN (identityChildren), with
  // their icons, none current -- never the root's own siblings (/.me, /users, /blockchain)
  {
    const kids = identityChildren(ns);
    assert.deepEqual(kids.map((x) => x.text).slice(0, 4), four);
    assert.ok(kids.every((x) => !x.current && x.icon !== undefined), 'icons, none current');
    assert.ok(!kids.some((x) => x.route === '/.me' || x.route === '/users'));
  }
  const landing = qrCapsuleLevel(ns, '/.me', { landing: true });
  assert.deepEqual(landing.siblings, []);
  assert.equal(landing.up, null);
  assert.deepEqual(identityChildren(ns).map((x) => [x.text, x.current]), four.map((t) => [t, false]));
  // site pages stay their own set at the top level; deeper levels are unchanged and ← climbs to the parent
  assert.deepEqual(view('/users').map((x) => x[0]), ['.me', 'users', 'blockchain', 'netget', 'GUI']);
  assert.deepEqual(view('/GUI/layout').map((x) => x[0]), ['themes', 'layout']);
  assert.equal(qrCapsuleLevel(ns, '/GUI/layout').up, '/GUI');
  assert.deepEqual(qrCapsuleLevel(ns, '/keychain/claim').siblings.map((x) => x.text), ['claim', 'admin-sign']);
  assert.equal(qrCapsuleLevel(ns, '/keychain/claim').up, '/keychain');
}
console.log('addressSiblings (namespace table): ok');
