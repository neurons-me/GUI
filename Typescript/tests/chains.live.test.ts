// chains.live (GRO-46): the chains view's reads against a real monad, GET only. For the shared dev-env:
//   CHAINS_BASE=http://localhost:7400 npx tsx tests/chains.live.test.ts
// Skipped without CHAINS_BASE. Any request that is not a GET fails the test (it never writes).
import assert from 'node:assert/strict';
import { readChainsSnapshots } from '../src/core/session/chainsRead';
import { buildChainsModel } from '../src/core/session/chainsModel';

const BASE = process.env.CHAINS_BASE;
if (!BASE) { console.log('chains.live: skipped (set CHAINS_BASE, e.g. http://localhost:7400)'); process.exit(0); }

const seen: string[] = [];
const getOnly: typeof fetch = async (input, init) => {
  const method = String(init?.method || 'GET').toUpperCase();
  assert.equal(method, 'GET', 'chains reads are GET only');
  seen.push(String(input));
  return fetch(input, init);
};

const snaps = await readChainsSnapshots([BASE, BASE + '/'], { fetchImpl: getOnly });
assert.equal(snaps.length, 1, 'one transport, one tree');
const s = snaps[0];
assert.equal(s.status, 'read', 'the root answers');
if (s.status !== 'read') process.exit(1);
assert.ok(seen.every((u) => /\/(blocks\?limit=\d+)?$/.test(new URL(u).pathname + new URL(u).search)), seen.join(' '));
const m = buildChainsModel(snaps);
const namespaces = m.nodes.filter((n) => n.kind === 'namespace').map((n) => n.namespace);
for (const u of s.users) assert.ok(namespaces.includes(u.username + '.' + s.root), 'every directory claim is a node: ' + u.username);
assert.ok(!m.nodes.some((n) => n.path.split('.').some((seg) => seg.startsWith('_'))), 'no secret-scope node');
const writes = m.nodes[0].writes;
const states = writes.reduce((acc: Record<string, number>, w) => { acc[w.state] = (acc[w.state] || 0) + 1; return acc; }, {});
for (const w of writes) if (w.state === 'verified') assert.ok(w.signer && w.signer.identityHash, 'a verified write names its signer');
const agents = m.nodes.filter((n) => n.agent).map((n) => n.namespace + (n.path ? '/' + n.path : '') + ':' + n.agent!.form + '/' + n.agent!.backing);
console.log('chains.live: ok', JSON.stringify({ root: s.root, claims: s.users.length, nodes: m.nodes.length, threads: m.threads.length, audiences: m.audiences.length, hiddenSystem: m.hiddenSystem, states, agents }));
