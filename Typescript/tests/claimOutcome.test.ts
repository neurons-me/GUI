// claimOutcome.ts: a claim whose answer was lost (TIMEOUT / NETWORK_ERROR) is asked for with the same identity
// (signIn) before anything is reported. Fakes stand in for the server; no network.
import assert from 'node:assert/strict';
import { claimWithReconcile, type ClaimStage } from '../src/core/session/claimOutcome';

type R = { namespace: string };
const OK: R = { namespace: 'ana.cleaker.me' };
const fail = (code: string) => () => Promise.reject(new Error(code));
const sleep = async () => {};

// a script of answers, one per call; records how many calls each side got
function script(answers: Array<R | string>) {
  let i = 0;
  const calls = { n: 0 };
  const fn = () => { calls.n++; const a = answers[Math.min(i++, answers.length - 1)]; return typeof a === 'string' ? Promise.reject(new Error(a)) : Promise.resolve(a); };
  return { fn, calls };
}
const run = (claim: Array<R | string>, signIn: Array<R | string>) => {
  const c = script(claim), s = script(signIn), stages: ClaimStage[] = [];
  const p = claimWithReconcile<R>({ claim: c.fn, signIn: s.fn, sleep, onStage: (x) => stages.push(x) });
  return { p, c: c.calls, s: s.calls, stages };
};

async function main() {
  // 1. the claim answers: no signIn at all
  { const r = run([OK], ['NEVER']); assert.deepEqual(await r.p, OK); assert.equal(r.s.n, 0); assert.deepEqual(r.stages, ['claiming']); }

  // 2. a definitive "no" from the server is reported as it is, never reconciled
  { const r = run(['NAMESPACE_TAKEN'], [OK]); await assert.rejects(r.p, /NAMESPACE_TAKEN/); assert.equal(r.s.n, 0); }
  { const r = run(['PROOF_INVALID'], [OK]); await assert.rejects(r.p, /PROOF_INVALID/); assert.equal(r.s.n, 0); }

  // 3. the answer was lost but the claim landed (pacoportilla, 2026-12-10): signIn opens it -> success, one claim only
  { const r = run(['TIMEOUT'], [OK]); assert.deepEqual(await r.p, OK); assert.equal(r.c.n, 1); assert.equal(r.s.n, 1); assert.deepEqual(r.stages, ['claiming', 'confirming']); }
  { const r = run(['NETWORK_ERROR'], [OK]); assert.deepEqual(await r.p, OK); }

  // 4. the server is still finishing: first signIn says not found, a later one opens it
  { const r = run(['TIMEOUT'], ['CLAIM_NOT_FOUND', OK]); assert.deepEqual(await r.p, OK); assert.equal(r.c.n, 1); assert.equal(r.s.n, 2); }
  { const r = run(['TIMEOUT'], ['TIMEOUT', 'TIMEOUT', OK]); assert.deepEqual(await r.p, OK); assert.equal(r.s.n, 3); }

  // 5. it really did not land: after the waits, claim once more
  { const r = run(['TIMEOUT', OK], ['CLAIM_NOT_FOUND']); assert.deepEqual(await r.p, OK); assert.equal(r.c.n, 2); assert.equal(r.s.n, 3); assert.deepEqual(r.stages, ['claiming', 'confirming', 'claiming']); }
  //    ...and if the first one landed meanwhile (taken, by us), signIn confirms it
  { const r = run(['TIMEOUT', 'NAMESPACE_TAKEN'], ['CLAIM_NOT_FOUND', 'CLAIM_NOT_FOUND', 'CLAIM_NOT_FOUND', OK]); assert.deepEqual(await r.p, OK); assert.equal(r.s.n, 4); }
  //    ...taken by another key: the second claim's own answer stands
  { const r = run(['TIMEOUT', 'NAMESPACE_TAKEN'], ['CLAIM_NOT_FOUND', 'CLAIM_NOT_FOUND', 'CLAIM_NOT_FOUND', 'CLAIM_VERIFICATION_FAILED']); await assert.rejects(r.p, /NAMESPACE_TAKEN/); }
  //    ...the second claim also loses its answer: unconfirmed, not failed
  { const r = run(['TIMEOUT', 'TIMEOUT'], ['CLAIM_NOT_FOUND']); await assert.rejects(r.p, /CLAIM_UNCONFIRMED/); }

  // 6. held by another key (signIn's proof is not the recorded key): NAMESPACE_TAKEN, no second claim
  { const r = run(['TIMEOUT'], ['CLAIM_VERIFICATION_FAILED']); await assert.rejects(r.p, /NAMESPACE_TAKEN/); assert.equal(r.c.n, 1); }

  // 7. nothing answers at all: CLAIM_UNCONFIRMED (never a false "failed"), and no second claim on a guess
  { const r = run(['TIMEOUT'], ['NETWORK_ERROR']); await assert.rejects(r.p, /CLAIM_UNCONFIRMED/); assert.equal(r.c.n, 1); assert.equal(r.s.n, 3); }

  // 8. another definitive signIn error is reported as it is
  { const r = run(['TIMEOUT'], ['PROOF_TIMESTAMP_INVALID']); await assert.rejects(r.p, /PROOF_TIMESTAMP_INVALID/); }

  // 9. the waits are taken between signIns (the first one asks at once)
  { const waited: number[] = []; const s = script(['CLAIM_NOT_FOUND', 'CLAIM_NOT_FOUND', OK]);
    await claimWithReconcile<R>({ claim: fail('TIMEOUT'), signIn: s.fn, waits: [0, 10, 20], sleep: async (ms) => { waited.push(ms); } });
    assert.deepEqual(waited, [10, 20]); }

  console.log('claimOutcome: all checks passed');
}
main().catch((e) => { console.error(e); process.exit(1); });
