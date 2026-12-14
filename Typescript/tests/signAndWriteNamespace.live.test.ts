// signAndWrite(expression, value, { namespace }) against a DISPOSABLE monad (GRO-43 follow-up). Not part of test:runtime.
//   (see guiState.live.test.ts for starting the throwaway monad; this.me >= 5.1.0 must resolve for the monad)
//   SIGNNS_INTERNAL_TOKEN=$(cat <the throwaway monad's tmp dir>/internal.token) \\
//   SIGNNS_MONAD=http://127.0.0.1:18343 SIGNNS_ROOT=gro43-test.local npx tsx tests/signAndWriteNamespace.live.test.ts
// What it pins: the owner of a root namespace, through a session of its own sub-namespace, writes INTO the root with
// { namespace: root }; a different identity (node user.root) trying the same is refused by the monad (the client does not
// check ownership); without the option the write lands in the session's own namespace as before.
import { createCleakerSession } from '../src/core/session/createCleakerSession';
import { deriveCompoundSeed } from '../src/gui/All.This/Cleaker/signedRequest';
import { deriveBranchProofSeed, importEd25519SigningKey, normalizeProofMessage, signEd25519Proof } from 'this.me';

const O = process.env.SIGNNS_MONAD, ROOT = process.env.SIGNNS_ROOT;
if (!O || !ROOT) { console.log('signAndWriteNamespace.live: skipped (set SIGNNS_MONAD, SIGNNS_ROOT)'); process.exit(0); }
let failed = 0;
const check = (n: string, ok: boolean, detail = '') => { if (!ok) failed += 1; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (detail ? '  — ' + detail : '')); };
const attempt = async <T,>(fn: () => Promise<T>) => { try { return { ok: true as const, value: await fn() }; } catch (e: any) { return { ok: false as const, code: String(e?.code || e?.name || ''), status: e?.status, message: String(e?.message || e).slice(0, 140) }; } };
const tag = Math.random().toString(36).slice(2, 8);
const mk = (username: string, password: string) => createCleakerSession({ username, password, namespace: ROOT, transportOrigin: O } as any) as any;

const ownerName = 'owner' + tag, ownerPw = 'pw-' + tag + '-owner';
const sub = mk(ownerName, ownerPw);
const subClaim = await attempt(() => sub.claimAndOpen(ownerName + '.' + ROOT));
check('0a. the owner identity holds ' + ownerName + '.' + ROOT, subClaim.ok, subClaim.ok ? '' : subClaim.code + ' ' + subClaim.message);

// The root's owner: the root namespace claimed with the SAME key this identity signs with (the monad stores the public key
// it is given, under an identity hash of its own; an operator claims the root this way, with the installation's internal token, as modules/monad's own Security tests do). A GUI session cannot make
// this claim itself (its proof is for <user>.<root>), so it is made by hand here.
const kernelSeed = deriveCompoundSeed(ownerName, ownerPw);
const { privateKey, publicKey } = await importEd25519SigningKey(await deriveBranchProofSeed(kernelSeed, ownerName));
const publicKeyRaw = Buffer.from(await crypto.subtle.exportKey('raw', publicKey)).toString('base64url');
const timestamp = Date.now();
const rootIdentity = 'root-' + tag; // an identity hash belongs to one claim: the root's claim carries its own, with the owner's key
const message = normalizeProofMessage({ identityHash: rootIdentity, expression: rootIdentity, namespace: ROOT, rootNamespace: ROOT, challenge: null, timestamp });
const proof = { message, signature: await signEd25519Proof(privateKey, message), publicKey: publicKeyRaw, timestamp };
const rawClaim = await fetch(O + '/', { method: 'POST', headers: { 'content-type': 'application/json', 'x-monad-internal-token': process.env.SIGNNS_INTERNAL_TOKEN || '' }, body: JSON.stringify({ operation: 'claim', namespace: ROOT, secret: kernelSeed, identityHash: rootIdentity, proof }) });
const claimedRoot = { ok: rawClaim.status === 201 };
check('0b. the owner identity claims the root namespace (same key)', claimedRoot.ok, 'HTTP ' + rawClaim.status + (claimedRoot.ok ? '' : ' ' + (await rawClaim.text()).slice(0, 900)));
const rootOwner = sub;

// public read of the root (the written paths are plain tree paths)
const readRoot = async (p: string) => { const res = await fetch(O + '/' + p.split('.').join('/'), { headers: { 'x-forwarded-host': ROOT } }); return res.status === 200 ? (await res.json())?.target?.value : undefined; };
if (claimedRoot.ok) {
  const w = await attempt(() => sub.signAndWrite('netget.domains.t' + tag, { v: 'owner' }, { namespace: ROOT }));
  check('1. the owner, from its sub-namespace session, writes into the root with { namespace: root }', w.ok, w.ok ? '' : w.code + ' ' + w.status + ' ' + w.message);
  const back = await attempt(() => readRoot('netget.domains.t' + tag));
  check('1b. the value is in the root', back.ok && JSON.stringify(back.value) === '{"v":"owner"}', JSON.stringify(back));
  const mirrored = sub.read('netget.domains.t' + tag);
  check('1c. not mirrored into the sub-namespace kernel (target is not the active namespace)', mirrored === undefined || mirrored === null || mirrored === '', JSON.stringify(mirrored));
}
const own = await attempt(() => sub.signAndWrite('profile.note', 'own', {}));
check('2. no option: the write lands in the session\'s own namespace as before', own.ok && (await sub.readConfirmed('profile.note')) === 'own', own.ok ? '' : own.message);

const node = mk('node' + tag, 'pw-' + tag + '-node');
await node.claimAndOpen('node' + tag + '.' + ROOT);
const bad = await attempt(() => node.signAndWrite('netget.domains.evil' + tag, { v: 'node' }, { namespace: ROOT }));
check('3. a different identity writing { namespace: root } is refused by the monad', !bad.ok, bad.ok ? 'ACCEPTED (security finding)' : (bad as any).code + ' status=' + (bad as any).status + ' ' + (bad as any).message);
const leaked = await attempt(() => readRoot('netget.domains.evil' + tag));
check('3b. and nothing of it is in the root', leaked.ok && leaked.value === undefined, JSON.stringify(leaked));
console.log(failed ? 'signAndWriteNamespace.live: ' + failed + ' FAILED' : 'signAndWriteNamespace.live: ok');
process.exit(failed ? 1 : 0);
