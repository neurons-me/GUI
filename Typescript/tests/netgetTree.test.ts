// The netget branch of a root as the read-only view shows it (netgetTreePresentation.ts).
import assert from 'node:assert/strict';
import { describeNetgetTree, entryIcon } from '../src/gui/All.This/netget/Tree/netgetTreePresentation';

const app = (o: any) => ({ owner: 'cleaker.me', source: 'root', releaseOnThisMachine: true, domains: [], ...o });
assert.equal(entryIcon('static'), 'web');
assert.equal(entryIcon('vite'), 'dns');

const v = describeNetgetTree({
  root: 'cleaker.me', mainServer: 'netget.site',
  apps: [
    app({ name: 'polls', entry: 'dist', release: 'v7', domains: ['polls.studio'] }),
    app({ name: 'neurons.me', entry: 'static', release: 'r1', releaseOnThisMachine: false, domains: ['www.neurons.me', 'Neurons.me', 'cleaker.me'] }),
    // one web app, two parts: its front end is files, its API a process
    app({ name: 'fulltrailer', entry: 'dist', release: 'r9', domains: ['fulltrailer.app'] }),
    app({ name: 'fulltrailer', entry: 'server', releaseOnThisMachine: null, domains: [] }),
  ],
  domains: [
    { domain: 'neurons.me', type: 'server', target: 'app:neurons.me' },
    { domain: 'trailer.example', type: 'server', target: 'app:fulltrailer' },
    { domain: 'cleaker.me', type: 'proxy' },
    { domain: 'Netget.site', type: 'proxy' },
    { domain: 'api.example', type: 'proxy', target: 'http://127.0.0.1:4000' },
    { domain: 'docs.example', type: 'static' },
    { domain: 'old.example', type: 'server', target: 'app:gone' },
  ],
  notServed: [{ name: 'delpais', reason: 'NEEDS_ROOT_APPROVAL' }, { name: 'x', reason: 'SOMETHING_NEW' }],
});
assert.deepEqual(v.webApps.map((w) => w.name), ['fulltrailer', 'neurons.me', 'polls']);
const ft = v.webApps[0];
assert.deepEqual(ft.files, { entry: 'dist', release: 'r9', state: 'served' });
assert.deepEqual(ft.process, { entry: 'server' });
// domains routed to a web app: from its row and from a full record's `app:<name>`, lower-cased, sorted, once
assert.deepEqual(ft.domains, ['fulltrailer.app', 'trailer.example']);
assert.deepEqual(v.webApps[1].domains, ['neurons.me', 'www.neurons.me']);
assert.equal(v.webApps[1].files?.state, 'release-missing');
assert.equal(v.webApps[2].process, undefined);
// domains to no web app; never the root's own name nor the main server's
const to = Object.fromEntries(v.otherDomains.map((d) => [d.domain, d.app ? `${d.to}:${d.app}` : d.to]));
assert.deepEqual(to, { 'api.example': 'other', 'docs.example': 'static', 'old.example': 'unknown:gone' });
assert.equal(v.mainServer, 'netget.site');
assert.deepEqual(v.notServed.map((n) => n.text), ['a process app: the root has not approved it', 'SOMETHING_NEW']);
assert.deepEqual(describeNetgetTree({}), { webApps: [], otherDomains: [], notServed: [] });
assert.equal(describeNetgetTree({ mainServer: '  ' }).mainServer, undefined);
console.log('netgetTree: ok');

// the machine: the installation's root first, then the operator's; the main server's name is never a namespace of it
import { describeNetgetMachine } from '../src/gui/All.This/netget/Tree/netgetTreePresentation';
const m = describeNetgetMachine({
  mainServer: ' netget.site ',
  namespaces: [
    { name: 'zeta.example', source: 'route' },
    { name: 'netget.site', source: 'route' },
    { name: 'cleaker.me', source: 'installation' },
    { name: 'Alpha.example', source: 'route' },
    { name: 'cleaker.me', source: 'route' },
  ],
});
assert.equal(m.mainServer, 'netget.site');
assert.deepEqual(m.namespaces.map((n) => n.name), ['cleaker.me', 'Alpha.example', 'zeta.example']);
assert.equal(describeNetgetMachine({ mainServer: null }).mainServer, undefined);
// a name listed twice keeps its installation row, whatever the order it came in
const dup = describeNetgetMachine({ namespaces: [{ name: 'localhost', source: 'route', monad: 'x' }, { name: 'localhost', source: 'installation', monad: 'netget' }] });
assert.deepEqual(dup.namespaces, [{ name: 'localhost', source: 'installation', monad: 'netget' }]);
console.log('netgetMachine: ok');
