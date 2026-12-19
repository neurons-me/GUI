// netget's machine as one tree (netgetMachineTree.ts): Gateway · Monads · Namespaces → WebApps → a web app's parts.
// What was not read says so (never "none"); routes are derived, never claimed as declared; the previews write nothing.
import assert from 'node:assert/strict';
import { monadHealth, netgetTreeChildren, netgetTreeEmpty, netgetTreeLeaf, previewNamespace, previewWebApp, webAppRoutes, type NetgetMachineInput } from '../src/gui/All.This/netget/Tree/netgetMachineTree';

const ok = (source: string) => ({ source, authority: 'this gateway', readState: 'ok' as const, observedAt: '2026-12-19T07:00:00.000Z' });
const app = (o: any) => ({ owner: 'localhost', source: 'root', releaseOnThisMachine: true, domains: [], ...o });

const machine: NetgetMachineInput = {
  address: '127.0.0.1:7410',
  mainServer: null,
  gateway: { read: ok('GET /gateway-identity'), bootstrapped: true, owner: '14f35855c49eab5ebbe45a363c604cb24027439f50ba8fd20309586888e52494', ownerUsername: 'devowner', adminCount: 1, scopes: ['apps:read'] },
  you: { namespace: 'devowner.localhost', standing: 'owner' },
  monads: { rows: [{ name: 'netget', root: 'localhost', states: ['registered', 'running'], port: 7411 }, { name: 'estudio', root: 'casa.test', states: ['registered', 'stopped'], port: 7499 }] },
  namespaces: [{
    name: 'localhost', source: 'installation', states: ['declared'],
    branch: {
      apps: [app({ name: 'portal', entry: 'static', release: 'r7', domains: ['estudio.home.arpa'] }), app({ name: 'api', entry: 'server' }), app({ name: 'old', entry: 'dist', releaseOnThisMachine: false })],
      domains: [],
    },
    claim: { claimed: true, source: 'GET /api/v1/claim-status?namespace=localhost · this gateway\'s monad' },
  }],
};

// the root: three branches, each with what its read established
const top = netgetTreeChildren(machine, []);
assert.deepEqual(top.map((n) => n.id), ['gateway', 'monads', 'namespaces']);
assert.equal(top[0].status, 'owner devowner');
assert.equal(top[1].status, '2 registered');
assert.equal(top[2].status, '1 served here');

// gateway: four leaves; the admins line is a count, never a list
assert.deepEqual(netgetTreeChildren(machine, ['gateway']).map((n) => n.id), ['overview', 'owners', 'keys', 'permissions']);
const owners = netgetTreeLeaf(machine, ['gateway', 'owners'])!;
assert.match(owners.lines.find((l) => l.label === 'owner')!.value, /^devowner · 14f35855…2494$/);
assert.match(owners.lines.find((l) => l.label === 'admins')!.value, /a count/);
assert.equal(owners.lines.find((l) => l.label === 'you')!.value, 'devowner.localhost · owner of this gateway');
assert.equal(owners.lines.find((l) => l.label === 'owner')!.source, 'GET /gateway-identity · this gateway');

// the monad mesh: each monad is its orb (alive / not / not known), a leaf with its record
const monads = netgetTreeChildren(machine, ['monads']);
assert.equal(top[1].label, 'Monad mesh');
assert.deepEqual(monads.map((m) => [m.id, m.kind, m.icon, m.orb, m.status]), [['netget', 'leaf', 'orb', true, 'registered · running · :7411'], ['estudio', 'leaf', 'orb', false, 'registered · stopped · :7499']]);
assert.equal(monadHealth(['registered', 'unknown']), null, 'a state the record does not say is not known, not stopped');
const estudio = netgetTreeLeaf(machine, ['monads', 'estudio'])!;
assert.equal(estudio.lines.find((l) => l.label === 'root')!.value, 'casa.test');
assert.match(estudio.note!, /not a health check/);

// a namespace: WebApps and its claim & hosting
assert.deepEqual(netgetTreeChildren(machine, ['namespaces', 'localhost']).map((n) => n.id), ['webapps', 'claim']);
const apps = netgetTreeChildren(machine, ['namespaces', 'localhost', 'webapps']);
assert.deepEqual(apps.map((a) => a.id), ['api', 'old', 'portal']);
assert.equal(apps.find((a) => a.id === 'old')!.tone, 'out', 'a release missing on this machine is said');

// a web app: its four parts, each counted; the rows of each
const parts = netgetTreeChildren(machine, ['namespaces', 'localhost', 'webapps', 'portal']);
assert.deepEqual(parts.map((p) => [p.id, p.status]), [['domains', '1'], ['processes', '0'], ['static', '1'], ['routes', '2']]);
assert.deepEqual(netgetTreeChildren(machine, ['namespaces', 'localhost', 'webapps', 'portal', 'domains']).map((d) => d.label), ['estudio.home.arpa']);
const routes = netgetTreeChildren(machine, ['namespaces', 'localhost', 'webapps', 'portal', 'routes']);
assert.deepEqual(routes.map((r) => r.label), ['/apps/portal/', 'estudio.home.arpa/']);
assert.ok(routes.every((r) => /derived$/.test(r.status!)), 'routes are derived from the one entry kind, never claimed as declared');
assert.deepEqual(webAppRoutes({ name: 'x', owner: 'o', source: 'root', domains: [] }), [], 'nothing serves it: no routes');
assert.match(netgetTreeEmpty(machine, ['namespaces', 'localhost', 'webapps', 'portal', 'processes']), /served from files/);
assert.match(netgetTreeEmpty(machine, ['namespaces', 'localhost', 'webapps', 'api', 'static']), /a process/);

// not read is "not known", never "none"
const unread: NetgetMachineInput = { address: '127.0.0.1', namespaces: [], namespacesUnknown: 'the gateway did not answer', monads: { unknown: 'sign in to read them' },
  gateway: { read: { ...ok('GET /gateway-identity'), readState: 'unreachable' } } };
const t2 = netgetTreeChildren(unread, []);
assert.equal(t2[0].status, 'owner not known');
assert.equal(t2[1].status, 'not read');
assert.equal(t2[2].status, 'not known');
assert.equal(netgetTreeEmpty(unread, ['monads']), 'sign in to read them');
assert.match(netgetTreeEmpty(unread, ['namespaces']), /^not known: the gateway did not answer/);
assert.match(netgetTreeLeaf(unread, ['gateway', 'owners'])!.lines[0].value, /^not known/);

// a root with no claim: says why nothing can be declared under it
const unclaimed: NetgetMachineInput = { ...machine, namespaces: [{ name: 'localhost', source: 'installation', branch: { apps: [], domains: [] }, claim: { claimed: false, source: 's' } }] };
assert.match(netgetTreeEmpty(unclaimed, ['namespaces', 'localhost', 'webapps']), /no claim yet/);
assert.match(netgetTreeLeaf(unclaimed, ['namespaces', 'localhost', 'claim'])!.note!, /Without a claim/);
// an apps read that failed: not known, not "no web apps"
const failed: NetgetMachineInput = { ...machine, namespaces: [{ name: 'localhost', source: 'installation', branch: { error: 'the gateway refused (500)' } }] };
assert.match(netgetTreeChildren(failed, ['namespaces', 'localhost'])[0].status!, /^not known: the gateway refused/);
assert.match(netgetTreeEmpty(failed, ['namespaces', 'localhost', 'webapps']), /^not known/);

// previews: validation, collisions, and they say nothing is written
assert.equal(previewNamespace('', []).ok, false);
assert.equal(previewNamespace('Bad_Name', []).ok, false);
assert.match(previewNamespace('localhost', ['localhost']).problem!, /already served/);
const pn = previewNamespace('estudio.test', ['localhost']);
assert.equal(pn.ok, true);
assert.ok(pn.steps.some((s) => /Nothing is created/.test(s)));
assert.match(previewWebApp('portal', 'localhost', ['portal']).problem!, /\/apps\/portal\/ is taken/);
const pw = previewWebApp('demo', 'localhost', ['portal'], false);
assert.equal(pw.ok, true);
assert.match(pw.steps[0], /no claim yet/);
assert.ok(pw.steps.some((s) => /localhost\/apps\/demo\//.test(s)));
assert.ok(pw.steps.some((s) => /Nothing is written/.test(s)));

// ── review 2026-12-19: unknown stays unknown everywhere, roles never read as one another ──────────────────────────
// a reader (runtimes-read grant) is not the owner; an admin is not the owner
const asYou = (standing: any) => netgetTreeLeaf({ ...machine, you: { namespace: 'ana.localhost', standing } }, ['gateway', 'owners'])!.lines.find((l) => l.label === 'you')!.value;
assert.match(asYou('reader'), /runtimes-read grant\): not an owner or admin/);
assert.doesNotMatch(asYou('reader'), /owner of this gateway/);
assert.match(asYou('admin'), /admin of this gateway \(not its owner\)/);
// the gateway read failed: Keys says not known, never "none anchored"
const keys = netgetTreeLeaf(unread, ['gateway', 'keys'])!.lines[0].value;
assert.match(keys, /^not known/);
assert.doesNotMatch(keys, /none anchored/);
assert.match(netgetTreeLeaf({ ...machine, gateway: { read: ok('GET /gateway-identity'), bootstrapped: false } }, ['gateway', 'keys'])!.lines[0].value, /none anchored \(no owner yet\)/);
// the /domains read failed: a web app's Domains (and Routes) are not "0"
const noDomains: NetgetMachineInput = { ...machine, namespaces: [{ ...machine.namespaces[0], branch: { ...machine.namespaces[0].branch!, domains: undefined, domainsUnknown: 'the gateway refused (500)' } }] };
const apiParts = netgetTreeChildren(noDomains, ['namespaces', 'localhost', 'webapps', 'api']);
assert.equal(apiParts.find((p) => p.id === 'domains')!.status, 'not known');
assert.match(netgetTreeEmpty(noDomains, ['namespaces', 'localhost', 'webapps', 'api', 'domains']), /^not known: the gateway refused/);
assert.match(netgetTreeChildren(noDomains, ['namespaces', 'localhost', 'webapps', 'portal'])[0].status!, /^1 known · the domains read failed/);
// an unreadable registry is not an empty mesh
assert.equal(netgetTreeChildren({ ...machine, monads: { unknown: 'the registry exists but could not be read' } }, [])[1].status, 'not read');



// review 2: starting is not alive; an apps read that failed never calls a mount free; skipped records are said
assert.equal(monadHealth(['registered', 'starting']), null);
assert.match(previewWebApp('portal', 'localhost', null).steps.join(' '), /not known whether it is free/);
assert.doesNotMatch(previewWebApp('portal', 'localhost', null).steps.join(' '), /\(free\)/);
assert.match(netgetTreeChildren({ ...machine, monads: { ...(machine.monads as any), skipped: 2 } }, [])[1].status!, /2 not readable/);

console.log('netgetMachineTree: ok');
