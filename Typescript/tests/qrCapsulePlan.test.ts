// The docked QR's railview (GRO-35, GRO-37): it unfolds along the two sides of the QR that point into the page from its
// corner -- the capsule of icons on the vertical side (Search and the entries, a divider, the actions), GUI.Address on
// the horizontal side -- never past the viewport.
import assert from 'node:assert/strict';
import { capsuleLength, capsuleSides, capsuleThickness, planQrCapsule, rectsTouch, CAPSULE_INSET, CAPSULE_OFFSET } from '../src/gui/All.This/Cleaker/Corner/qrCapsulePlan';

assert.deepEqual(capsuleSides('top-left'), { vertical: 'down', horizontal: 'right' });
assert.deepEqual(capsuleSides('top-right'), { vertical: 'down', horizontal: 'left' });
assert.deepEqual(capsuleSides('bottom-left'), { vertical: 'up', horizontal: 'right' });
assert.deepEqual(capsuleSides('bottom-right'), { vertical: 'up', horizontal: 'left' });

const viewport = { width: 1280, height: 800 };
const inView = (r: { left: number; top: number; right: number; bottom: number }, vp = viewport) =>
  r.left >= CAPSULE_INSET - 0.5 && r.top >= CAPSULE_INSET - 0.5 && r.right <= vp.width - CAPSULE_INSET + 0.5 && r.bottom <= vp.height - CAPSULE_INSET + 0.5;
const TL = { left: 8, top: 8, right: 56, bottom: 56 };

// top-left: the entries down from the QR, the actions at the far (bottom) end of the same line, the address to the right
{
  const p = planQrCapsule({ corner: 'top-left', anchor: TL, viewport, entries: 5, actions: 4, address: 240 });
  assert.equal(p.vertical.side, 'down');
  assert.equal(p.horizontal?.side, 'right');
  assert.equal(p.vertical.length, capsuleLength(5));
  assert.equal(p.foot!.length, capsuleLength(4));
  assert.equal(p.foot!.rect.bottom, viewport.height - CAPSULE_INSET, 'the actions sit against the far edge');
  assert.equal(p.foot!.rect.left, p.vertical.rect.left, 'on the same line as the entries');
  assert.ok(!rectsTouch(p.vertical.rect, p.foot!.rect) && inView(p.foot!.rect));
  assert.ok(p.vertical.rect.top >= 56 + CAPSULE_OFFSET && p.horizontal!.rect.left >= 56 + CAPSULE_OFFSET);
  assert.equal(p.horizontal!.length, 240);
  assert.ok(inView(p.vertical.rect) && inView(p.horizontal!.rect));
  assert.ok(!rectsTouch(p.vertical.rect, p.horizontal!.rect));
  // the strip is centred on the QR, as thick as the capsule
  assert.equal(p.horizontal!.rect.bottom - p.horizontal!.rect.top, capsuleThickness);
}
// no address: no strip
{
  const p = planQrCapsule({ corner: 'top-left', anchor: TL, viewport, entries: 5, actions: 4 });
  assert.equal(p.horizontal, null);
}
// top-right: down and left, the strip anchored by its right edge (grows away from the QR)
{
  const p = planQrCapsule({ corner: 'top-right', anchor: { left: 1224, top: 8, right: 1272, bottom: 56 }, viewport, entries: 5, actions: 4, address: 300 });
  assert.equal(p.vertical.side, 'down');
  assert.equal(p.horizontal?.side, 'left');
  assert.equal(p.horizontal?.right, 1280 - (1224 - CAPSULE_OFFSET));
  assert.ok(p.horizontal!.rect.right < 1224);
  assert.ok(inView(p.vertical.rect) && inView(p.horizontal!.rect));
  assert.ok(p.vertical.rect.right <= viewport.width - CAPSULE_INSET);
}
// bottom-left / bottom-right: up, anchored by its bottom edge
{
  const bl = planQrCapsule({ corner: 'bottom-left', anchor: { left: 8, top: 744, right: 56, bottom: 792 }, viewport, entries: 5, actions: 4, address: 200 });
  assert.equal(bl.vertical.side, 'up');
  assert.equal(bl.vertical.bottom, 800 - (744 - CAPSULE_OFFSET));
  assert.ok(bl.vertical.rect.bottom < 744 && inView(bl.vertical.rect));
  assert.equal(bl.horizontal?.side, 'right');
  const br = planQrCapsule({ corner: 'bottom-right', anchor: { left: 1224, top: 744, right: 1272, bottom: 792 }, viewport, entries: 5, actions: 4, address: 200 });
  assert.deepEqual([br.vertical.side, br.horizontal?.side], ['up', 'left']);
  // bottom: the actions at the top edge, the entries' room stopping short of them
  assert.equal(bl.foot!.rect.top, CAPSULE_INSET);
  assert.ok(!rectsTouch(bl.vertical.rect, bl.foot!.rect));
}
// a phone (390 wide): a long address is capped by its room, never past the edge
{
  const vp = { width: 390, height: 844 };
  const p = planQrCapsule({ corner: 'top-left', anchor: TL, viewport: vp, entries: 5, actions: 4, address: 2000 });
  assert.equal(p.horizontal!.length, p.horizontal!.room);
  assert.ok(inView(p.horizontal!.rect, vp) && inView(p.vertical.rect, vp));
}
// a short viewport: the capsule is capped by its room (it scrolls inside), never past the edge
{
  const p = planQrCapsule({ corner: 'top-left', anchor: TL, viewport: { width: 390, height: 240 }, entries: 5, actions: 4 });
  assert.ok(p.vertical.length <= 240 - CAPSULE_INSET - p.vertical.top!);
  assert.ok(!rectsTouch(p.vertical.rect, p.foot!.rect), 'short: the entries scroll, they never run under the actions');
  assert.equal(p.vertical.length, p.vertical.room);
  assert.equal(p.vertical.rect.right - p.vertical.rect.left, capsuleThickness);
}
console.log('qrCapsulePlan: ok');
