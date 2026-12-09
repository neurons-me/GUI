// Fishing for the right .me (Cleaker's QR panel): the candidates in order of trust, and the first that answers wins.
import assert from 'node:assert/strict';
import { fishNamespace, namespaceCandidates, resolveCornerNamespace } from '../src/gui/All.This/Cleaker/Corner/cleakerCorner';

const page = { protocol: 'https:', hostname: 'neurons-me.github.io' };
const names = (c: Array<{ namespace: string; source: string }>) => c.map((x) => `${x.namespace}:${x.source}`);

// the author's namespace first, then the page's own host as an address
assert.deepEqual(names(namespaceCandidates({ stored: null, author: 'cleaker.me', page })), ['cleaker.me:declared', 'neurons-me.github.io:address']);
// no author: only the address
assert.deepEqual(names(namespaceCandidates({ stored: null, page })), ['neurons-me.github.io:address']);
// the person's choice is final: theirs alone, or none when they chose none
assert.deepEqual(names(namespaceCandidates({ stored: 'suign.me', author: 'cleaker.me', page })), ['suign.me:declared']);
assert.deepEqual(namespaceCandidates({ stored: '', author: 'cleaker.me', page }), []);
// the author declaring none is final too
assert.deepEqual(namespaceCandidates({ stored: null, author: null, page }), []);
// a page with no address (file:) adds nothing; the same host is not listed twice
assert.deepEqual(names(namespaceCandidates({ stored: null, author: 'cleaker.me', page: { protocol: 'file:', hostname: '' } })), ['cleaker.me:declared']);
assert.deepEqual(names(namespaceCandidates({ stored: null, author: 'cleaker.me', page: { protocol: 'https:', hostname: 'cleaker.me' } })), ['cleaker.me:declared']);
// the first candidate is what the corner starts with
for (const input of [{ stored: null, author: 'cleaker.me', page }, { stored: null, page }, { stored: 'suign.me', page }, { stored: '', page }, { stored: null, author: null, page }]) {
  const first = namespaceCandidates(input)[0] ?? { namespace: null, source: 'none' };
  assert.deepEqual(resolveCornerNamespace(input), first);
}

const answering = (...up: string[]) => async (c: { namespace: string }) => up.includes(c.namespace);
const cands = namespaceCandidates({ stored: null, author: 'cleaker.me', page });
// the first in order that answers wins, even when a later one answers too
assert.deepEqual(await fishNamespace(cands, answering('cleaker.me', 'neurons-me.github.io')), { candidate: cands[0], answered: true });
// the declared one is down: the address that answers is taken
assert.deepEqual(await fishNamespace(cands, answering('neurons-me.github.io')), { candidate: cands[1], answered: true });
// none answers: the first stays, unanswered; a probe that throws counts as no answer
assert.deepEqual(await fishNamespace(cands, answering()), { candidate: cands[0], answered: false });
assert.deepEqual(await fishNamespace(cands, async () => { throw new Error('offline'); }), { candidate: cands[0], answered: false });
// nothing to fish
assert.deepEqual(await fishNamespace([], answering('x')), { candidate: null, answered: false });

console.log('namespaceFishing ok');
