// chainsModel (GRO-46): trees, threads across roots, audiences, attribution, both agent forms, and the privacy rules.
import assert from 'node:assert/strict';
import { buildChainsModel, type LedgerBlock, type RootSnapshot } from '../src/core/session/chainsModel';
import { audienceIdOf } from '../src/core/session/envelopeAudience';

const HA = 'a'.repeat(64), HB = 'b'.repeat(64), HC = 'c'.repeat(64), HX = 'e'.repeat(64), HZ = 'f'.repeat(64);
const KA = '-----BEGIN PUBLIC KEY-----\nKEY-ANA\n-----END PUBLIC KEY-----', KB = '-----BEGIN PUBLIC KEY-----\nKEY-BOB\n-----END PUBLIC KEY-----';
const KC = '-----BEGIN PUBLIC KEY-----\nKEY-CAROL\n-----END PUBLIC KEY-----';

const tree = { or: [{ leaf: HA }, { and: [{ leaf: HB }, { leaf: HC }] }] };
const envelope = { version: 1, audience: audienceIdOf([[HA], [HB, HC]]), epoch: 2, ciphertext: { ct: 'zz' }, tree };
const selfSealed = { sealed: 'A256GCM', v: 1, iv: 'i', ct: 'c' };

let t = 1000;
const row = (ns: string, path: string, extra: Partial<LedgerBlock> = {}): LedgerBlock => ({ memoryHash: 'm' + (++t), prevMemoryHash: 'missing-' + t, timestamp: t, namespace: ns, path, operator: null, value: 'v' + t, ...extra });
const signed = (h: string, grant: string | null = null, verified = true) => ({ attribution: 'signed', signedBy: { identityHash: h, grant, verified, ...(verified ? {} : { reason: 'SIGNATURE_INVALID' }) } });

const blocksA: LedgerBlock[] = [
  row('ana.a.test', 'notes.x', signed(HA)),
  row('ana.a.test', 'notes.y', { attribution: 'current-claim', authorIdentityHash: HA }),
  row('ana.a.test', 'notes.bad', signed(HA, null, false)),
  row('ana.a.test', 'box.shared', { value: envelope, ...signed(HA) }),
  row('ana.a.test', 'gui', { value: selfSealed, attribution: 'current-claim', authorIdentityHash: HA }),
  row('ana.a.test', 'agents.codex.notes', signed(HX, 'grant:ana->codex#1')),
  row('ana.a.test', 'agents.old.x', { attribution: 'current-claim', authorIdentityHash: HA }),
  row('bob.a.test', 'agent', { value: { kind: 'agent', name: 'bob', environment: 'test' }, attribution: 'current-claim', authorIdentityHash: HB }),
  row('carol.a.test', 'agent', { value: { kind: 'agent', name: 'carol' }, ...signed(HC) }),
  row('ana.a.test', 'hidden.secret', { disclosure: 'closed' }),
  row('ana.a.test', '_.vault', { operator: '_' }),
  row('ana.a.test', 'wallet.k', { operator: '_' }),
  row('a.test', 'surface.host.cpu', {}),
  row('a.test', '', { operator: '@', value: { __id: 'monad' } }),
  row('nobody.zzz', 'notes', {}),
];
const snaps: RootSnapshot[] = [
  { status: 'read', root: 'a.test', transport: 'http://a.test', users: [{ username: 'ana', identityHash: HA, publicKey: KA }, { username: 'bob', identityHash: HB, publicKey: KB }, { username: 'carol', identityHash: HC, publicKey: KC }], blocks: blocksA },
  { status: 'read', root: 'b.test', transport: 'http://b.test', users: [{ username: 'ana', identityHash: HA, publicKey: KA }], blocks: [row('ana.b.test', 'hello', signed(HA))] },
  { status: 'no_link', root: 'c-nolink.test' },
  { status: 'unreachable', root: 'd.test', transport: 'http://d.test', code: 'NETWORK' },
];

const m = buildChainsModel(snaps, { viewer: { identityHashes: [HB] } });
const n = (ns: string, path = '') => m.nodes.find((x) => x.namespace === ns && x.path === path);
const dump = JSON.stringify(m);

// trees
assert.deepEqual(m.roots.map((r) => [r.root, r.status]), [['a.test', 'read'], ['b.test', 'read'], ['d.test', 'unreachable']]);
assert.equal(n('a.test')!.kind, 'root');
assert.equal(n('ana.a.test')!.kind, 'namespace');
assert.equal(n('ana.a.test', 'notes')!.kind, 'branch');
assert.equal(n('ana.a.test', 'notes.x')!.kind, 'leaf');
assert.equal(n('ana.a.test', 'agents.codex')!.kind, 'leaf', 'deeper paths fold into their two-segment node');
assert.equal(n('ana.a.test', 'notes.x')!.address, 'me://ana.a.test:read/notes.x');
assert.equal(n('d.test')!.status, 'unreachable');
assert.equal(n('d.test')!.childIds.length, 0);
assert.equal(m.nodes[0].id, n('a.test')!.id, 'depth-first, roots in order');
assert.ok(!m.nodes.some((x) => x.namespace === 'nobody.zzz'), 'a row of another root is not drawn under this one');

// the same key under two roots: one thread
assert.equal(m.threads.length, 1);
assert.deepEqual(m.threads[0].namespaces.sort(), ['ana.a.test', 'ana.b.test']);
assert.equal(m.threads[0].via, 'both');
assert.equal(n('ana.a.test')!.claim!.threadId, m.threads[0].id);
assert.equal(n('ana.b.test')!.claim!.threadId, m.threads[0].id);
assert.equal(n('bob.a.test')!.claim!.threadId, null);
assert.equal(n('bob.a.test')!.claim!.held, true, 'the viewer holds bob');
assert.equal(n('ana.a.test')!.claim!.fingerprint, HA.slice(0, 8));
// same identity, different keys (a vault root under two usernames): still one thread, via identityHash
{
  const v = buildChainsModel([{ status: 'read', root: 'r.test', transport: 'x', users: [{ username: 'p', identityHash: HZ, publicKey: KA }, { username: 'q', identityHash: HZ, publicKey: KB }], blocks: [] }]);
  assert.equal(v.threads.length, 1);
  assert.equal(v.threads[0].via, 'identityHash');
}

// attribution: verified / attributed / failed / none
const w = (path: string) => n('ana.a.test')!.writes.find((x) => x.path === path)!;
assert.equal(w('notes.x').state, 'verified');
assert.equal(w('notes.x').actor, 'claim');
assert.deepEqual(w('notes.x').signer!.names, ['ana.a.test', 'ana.b.test']);
assert.equal(w('notes.y').state, 'attributed');
assert.equal(w('notes.y').actor, null, 'an attribution proves no actor');
assert.equal(w('notes.bad').state, 'failed');
assert.equal(w('notes.bad').reason, 'SIGNATURE_INVALID');
assert.equal(n('ana.b.test')!.writes[0].state, 'verified');
assert.equal(buildChainsModel([{ status: 'read', root: 'a.test', transport: 'x', users: [], blocks: [row('z.a.test', 'p', {})] }]).nodes.find((x) => x.namespace === 'z.a.test')!.writes[0].state, 'none');
// newest first
const ts = n('ana.a.test')!.writes.map((x) => x.timestamp);
assert.deepEqual(ts, ts.slice().sort((a, b) => b - a));

// agents, both forms (AgentsInTheTree.md §3)
assert.deepEqual(n('bob.a.test')!.agent, { name: 'bob', form: 'claim', backing: 'declared' }, 'an unsigned record is declared');
assert.deepEqual(n('carol.a.test')!.agent, { name: 'carol', form: 'claim', backing: 'signed' }, 'a record signed by its own claim');
assert.deepEqual(n('ana.a.test', 'agents.codex')!.agent, { name: 'codex', form: 'executor', backing: 'grant' });
const ex = w('agents.codex.notes');
assert.equal(ex.actor, 'executor');
assert.equal(ex.grant, 'grant:ana->codex#1');
assert.deepEqual(ex.signer!.names, [], 'an executor key has no claim');
assert.deepEqual(n('ana.a.test', 'agents.old')!.agent, { name: 'old', form: 'executor', backing: 'declared' }, 'a branch name alone is declared');

// audiences: the member sees the formula, anyone else only a lock
const box = n('ana.a.test', 'box.shared')!;
assert.equal(box.sealed!.member, true);
if (box.sealed!.member) {
  assert.equal(box.sealed!.kind, 'audience');
  assert.equal(box.sealed!.formula, 'ana.a.test OR (you AND carol.a.test)');
  assert.equal(box.sealed!.canOpen, false, 'bob opens it only together with carol');
  assert.equal(box.sealed!.epoch, 2);
}
assert.equal(w('box.shared').sealed, true);
assert.equal(w('box.shared').preview, undefined, 'a sealed value is never previewed');
const stranger = buildChainsModel(snaps, { viewer: { identityHashes: [HZ] } });
const sbox = stranger.nodes.find((x) => x.namespace === 'ana.a.test' && x.path === 'box.shared')!;
assert.deepEqual(sbox.sealed, { member: false }, 'a lock and nothing else: no kind, formula, count or id');
assert.deepEqual(stranger.nodes.find((x) => x.namespace === 'ana.a.test' && x.path === 'gui')!.sealed, { member: false });
assert.ok(!JSON.stringify(stranger.audiences).includes(envelope.audience), 'no audience id for a non-member');
const owner = buildChainsModel(snaps, { viewer: { identityHashes: [HA] } });
const ogui = owner.nodes.find((x) => x.namespace === 'ana.a.test' && x.path === 'gui')!.sealed!;
assert.equal(ogui.member && ogui.kind, 'self');
assert.equal(n('ana.a.test', 'gui')!.sealed!.member, false, 'bob is not the owner of ana\'s sealed state');
assert.equal(m.audiences.length, 2);

// no trace: closed rows, secret scopes, roots without a link
assert.ok(!dump.includes('hidden.secret') && !m.nodes.some((x) => x.path.startsWith('hidden')), 'a closed row leaves no node and no write');
assert.ok(!dump.includes('_.vault') && !dump.includes('wallet'), 'secret-scope rows leave no trace');
assert.ok(!dump.includes('c-nolink'), 'a root with no link leaves no trace');
assert.ok(!JSON.stringify(buildChainsModel(snaps, { includeSystem: true })).includes('_.vault'), 'not even with system rows shown');

// system rows hidden by default, counted; shown on request
assert.equal(m.hiddenSystem, 2);
assert.ok(!n('a.test', 'surface'));
const sys = buildChainsModel(snaps, { includeSystem: true });
assert.equal(sys.hiddenSystem, 0);
assert.ok(sys.nodes.some((x) => x.namespace === 'a.test' && x.path === 'surface'));

// no gaps: predecessors that are not there are carried, never judged
assert.ok(!/"(gap|missing|broken)"/i.test(dump));
assert.equal(w('notes.x').prevMemoryHash.startsWith('missing-'), true);

console.log('chainsModel: ok');
