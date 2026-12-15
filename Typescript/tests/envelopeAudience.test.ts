// envelopeAudience (GRO-46): the coalitions read from an envelope's own tree, checked against this.me's real seal/open.
import assert from 'node:assert/strict';
import ME from 'this.me';
import { audienceIdOf, canOpenWith, coalitionsOfEnvelope, formatCoalitions, isEnvelopeValue, isMemberOf, isSelfSealedValue, readEnvelopeAudience } from '../src/core/session/envelopeAudience';

const kernel = ME as any;

async function identity(id: string) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits', 'deriveKey']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { id, pub: { identityHash: id, publicKey: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y } }, key: { identityHash: id, privateKey: pair.privateKey } };
}

// pure rules first: OR, AND, absorption, order
const env = (tree: any) => ({ version: 1 as const, audience: '', epoch: 1, ciphertext: {}, tree });
assert.deepEqual(coalitionsOfEnvelope(env({ leaf: 'b' })), [['b']]);
assert.deepEqual(coalitionsOfEnvelope(env({ or: [{ leaf: 'b' }, { leaf: 'a' }] })), [['a'], ['b']]);
assert.deepEqual(coalitionsOfEnvelope(env({ and: [{ leaf: 'b' }, { leaf: 'a' }] })), [['a', 'b']]);
assert.deepEqual(coalitionsOfEnvelope(env({ or: [{ leaf: 'a' }, { and: [{ leaf: 'a' }, { leaf: 'b' }] }] })), [['a']], 'a absorbs a AND b');
assert.deepEqual(coalitionsOfEnvelope(env({ and: [{ or: [{ leaf: 'a' }, { leaf: 'b' }] }, { leaf: 'c' }] })), [['a', 'c'], ['b', 'c']]);
assert.throws(() => coalitionsOfEnvelope(env({ and: [] })));
assert.throws(() => coalitionsOfEnvelope(env({ leaf: 3 })));
assert.equal(formatCoalitions([['a'], ['b', 'c']], (x) => x.toUpperCase()), 'A OR (B AND C)');
assert.equal(formatCoalitions([['b', 'c']], (x) => x), 'b AND c');
assert.equal(formatCoalitions([]), '(no one)');
assert.equal(canOpenWith([['a'], ['b', 'c']], ['b']), false);
assert.equal(canOpenWith([['a'], ['b', 'c']], ['c', 'b']), true);
assert.equal(isMemberOf([['a'], ['b', 'c']], ['c']), true);
assert.equal(isMemberOf([['a'], ['b', 'c']], ['z']), false);
assert.equal(isSelfSealedValue({ sealed: 'A256GCM', v: 1, iv: 'x', ct: 'y' }), true);
assert.equal(isEnvelopeValue({ sealed: 'A256GCM', v: 1, iv: 'x', ct: 'y' }), false);
assert.deepEqual(readEnvelopeAudience('hello'), { ok: false, reason: 'NOT_AN_ENVELOPE' });

// against the real algebra: same coalitions, same id, and the id check openAudience makes
if (typeof kernel.sealAudience !== 'function') {
  console.log('envelopeAudience: pure rules ok; real seal skipped (this.me does not expose sealAudience)');
} else {
  const [you, claude, grok] = await Promise.all([identity('h-you'), identity('h-claude'), identity('h-grok')]);
  const formula = [you.pub, { and: [claude.pub, grok.pub] }];
  const sealed = JSON.parse(JSON.stringify(await kernel.sealAudience({ secret: 42 }, formula, { epoch: 3 })));
  const read = readEnvelopeAudience(sealed);
  assert.ok(read.ok, 'a real envelope reads');
  if (read.ok) {
    assert.deepEqual(read.coalitions, [['h-you'], ['h-claude', 'h-grok']]);
    assert.equal(read.audienceId, sealed.audience);
    assert.equal(read.audienceId, kernel.audienceId(formula), 'the same id this.me gives the formula');
    assert.equal(audienceIdOf(read.coalitions), sealed.audience);
    assert.equal(read.epoch, 3);
    assert.deepEqual(read.members, ['h-claude', 'h-grok', 'h-you']);
  }
  // what the coalitions say opens, opens; what they say does not, does not
  assert.deepEqual(await kernel.openAudience(sealed, [you.key]), { secret: 42 });
  assert.deepEqual(await kernel.openAudience(sealed, [claude.key, grok.key]), { secret: 42 });
  await assert.rejects(() => kernel.openAudience(sealed, [claude.key]));
  assert.equal(canOpenWith((read as any).coalitions, ['h-claude']), false);
  // a tree that does not hash to the envelope's id: refused here exactly as openAudience refuses it
  const tampered = JSON.parse(JSON.stringify(sealed));
  tampered.tree = { or: [tampered.tree, { leaf: 'h-mallory', wrapped: tampered.tree.or?.[0]?.wrapped ?? {} }] };
  assert.deepEqual(readEnvelopeAudience(tampered), { ok: false, reason: 'ID_MISMATCH' });
  await assert.rejects(() => kernel.openAudience(tampered, [you.key]));
  console.log('envelopeAudience: ok (checked against this.me seal/open)');
}
