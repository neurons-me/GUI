// chainsLayout (GRO-46): rows, indentation, lanes per thread, lane reuse and folding.
import assert from 'node:assert/strict';
import { buildChainsModel, type RootSnapshot } from '../src/core/session/chainsModel';
import { layoutChains, visibleNodes, ROW_H, INDENT_W, LANE_W, GUTTER_PAD } from '../src/react/session/chainsLayout';

const user = (u: string, k: string) => ({ username: u, identityHash: k.repeat(64).slice(0, 64), publicKey: 'PK-' + k });
const snap = (root: string, users: ReturnType<typeof user>[]): RootSnapshot => ({ status: 'read', root, transport: 'http://' + root, users, blocks: [] });

// two roots; ana shares a key across both, bob too: their spans overlap -> two lanes
{
  const m = buildChainsModel([snap('a.test', [user('ana', '1'), user('bob', '2')]), snap('b.test', [user('ana', '1'), user('bob', '2')])]);
  const l = layoutChains(m);
  assert.equal(l.rows.length, 6);
  assert.deepEqual(l.rows.map((r) => r.y), [0, 1, 2, 3, 4, 5].map((i) => i * ROW_H + ROW_H / 2));
  assert.equal(l.lanes.length, 2);
  assert.deepEqual(l.lanes.map((x) => x.lane).sort(), [0, 1]);
  assert.equal(l.gutter, GUTTER_PAD * 2 + 2 * LANE_W);
  const root = l.rows[0], ns = l.rows[1];
  assert.equal(ns.x - root.x, INDENT_W, 'indented by depth');
  for (const lane of l.lanes) {
    assert.equal(lane.stops.length, 2);
    assert.ok(lane.fromY < lane.toY);
  }
}
// threads that do not overlap reuse a lane
{
  const m = buildChainsModel([snap('a.test', [user('ana', '1')]), snap('b.test', [user('ana', '1')]), snap('c.test', [user('bob', '2')]), snap('d.test', [user('bob', '2')])]);
  const l = layoutChains(m);
  assert.equal(l.lanes.length, 2);
  assert.deepEqual(l.lanes.map((x) => x.lane), [0, 0]);
  assert.equal(l.gutter, GUTTER_PAD * 2 + LANE_W);
}
// folding a root hides its descendants; a thread left with one visible claim draws no lane
{
  const m = buildChainsModel([snap('a.test', [user('ana', '1')]), snap('b.test', [user('ana', '1')])]);
  const folded = new Set([m.roots[0].nodeId]);
  assert.equal(visibleNodes(m, folded).length, 3);
  const l = layoutChains(m, folded);
  assert.equal(l.rows.length, 3);
  assert.equal(l.rows[0].collapsed, true);
  assert.equal(l.rows[0].hasChildren, true);
  assert.equal(l.lanes.length, 0);
  assert.equal(l.gutter, GUTTER_PAD * 2 + LANE_W, 'the gutter keeps one lane of room');
}
// nothing read: an empty layout with one row of height
{
  const l = layoutChains(buildChainsModel([]));
  assert.equal(l.rows.length, 0);
  assert.equal(l.height, ROW_H);
}
console.log('chainsLayout: ok');
