// searchGraphUrl.test.ts -- kind 'url' in the top-bar search: a place opens in /url, a walk runs from the open page.
// Run: npx tsx tests/searchGraphUrl.test.ts
import assert from 'node:assert/strict';
import { isPlaceQuery, isWalkQuery, querySearchGraph, urlQueryItems } from '../src/runtime/searchGraph';

// a place: http(s) with a host; the route carries the exact (normalized) href
const [open] = querySearchGraph('https://es.wikipedia.org/wiki/Pastor_alemán');
assert.equal(open.kind, 'url');
assert.equal(open.route, `/url?open=${encodeURIComponent('https://es.wikipedia.org/wiki/Pastor_alem%C3%A1n')}`);
assert.equal(querySearchGraph('  https://a.test/x?q=1#s  ').length, 1, 'only the Open result: a place is not a word to match');
assert.equal(new URLSearchParams(querySearchGraph('https://a.test/x?q=1&b=2#s')[0].route!.split('?')[1]).get('open'), 'https://a.test/x?q=1&b=2#s', 'query and fragment survive');

// not places: no scheme, other schemes, no host
for (const q of ['es.wikipedia.org', 'javascript:alert(1)', 'ftp://a.test/x', 'https://', 'http:// x', 'users']) {
  assert.equal(isPlaceQuery(q), false, q);
}

// a walk only from an open page
const expr = 'links[path == "/wiki/Alemania"].links[1..3]';
assert.equal(isWalkQuery(expr), true);
assert.deepEqual(querySearchGraph(expr), [], 'nothing open: nothing to walk from');
const [w] = querySearchGraph(expr, { openHref: 'https://w.test/a' });
assert.equal(w.kind, 'url');
const p = new URLSearchParams(w.route!.split('?')[1]);
assert.deepEqual([p.get('open'), p.get('walk')], ['https://w.test/a', expr]);
for (const q of ['linksy', 'link', 'Links[1]']) assert.equal(isWalkQuery(q), false, q);

// ordinary words still search the document
assert.ok(querySearchGraph('users').every((r) => r.kind !== 'url'));
assert.deepEqual(urlQueryItems('users'), []);

console.log('searchGraphUrl: ok');
