// The centred QR.me and the docked QR are one object: the one that appears starts where the other was (qrMorph.ts).
import assert from 'node:assert/strict';
import { morphFrom } from '../src/gui/Layout/Position/qrMorph';

// centred QR code (128 px at 304,226) -> docked cell (48 px at 8,8): starts at the centre, 128/48 times bigger
{
  const m = morphFrom({ left: 304, top: 226, width: 128, height: 128 }, { left: 8, top: 8, width: 48, height: 48 })!;
  assert.equal(m.dx, 304 + 64 - 32);
  assert.equal(m.dy, 226 + 64 - 32);
  assert.ok(Math.abs(m.s - 128 / 48) < 1e-9);
}
// back: docked -> centred, the inverse
{
  const m = morphFrom({ left: 8, top: 8, width: 48, height: 48 }, { left: 304, top: 226, width: 128, height: 128 })!;
  assert.equal(m.dx, -(304 + 64 - 32));
  assert.ok(Math.abs(m.s - 48 / 128) < 1e-9);
}
// same place and size, or nothing measured: no motion
assert.equal(morphFrom({ left: 8, top: 8, width: 48, height: 48 }, { left: 8, top: 8, width: 48, height: 48 }), null);
assert.equal(morphFrom({ left: 0, top: 0, width: 0, height: 0 }, { left: 8, top: 8, width: 48, height: 48 }), null);
console.log('qrMorph: ok');
