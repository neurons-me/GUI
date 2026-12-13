// Catalog tokens and the glass surface over media.
// 1. No theme's blur.* colour carries a stray ';' inside its value (neurons dark/light did: 'rgba(34, 83, 70, 0.55);').
// 2. Every token id in the Catalog is unique (GhostShell copied LunaHex's "LunaHex-dark" / "LunaHex-light").
// 3. glassSurface: ink, mutedInk and accent meet their contrast targets on the real translucent glass, composited over
//    pure black and over pure white (the worst-case media behind it), for all 16 theme·mode pairs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeMuiTheme } from '../src/gui/Theme/fromTokens';
import {
  glassSurface,
  glassContrast,
  GLASS_INK_MIN_CONTRAST,
  GLASS_MUTED_MIN_CONTRAST,
  GLASS_ACCENT_MIN_CONTRAST,
} from '../src/gui/Theme/glassSurface';

const dir = path.resolve('src/gui/Theme/Catalog/themes');
const themes = fs.readdirSync(dir).filter((t) => fs.existsSync(path.join(dir, t, 'dark.tokens.ts'))).sort();
assert.equal(themes.length, 8, 'expected the 8 catalog themes, found ' + themes.join(', '));

// 1. blur tokens
const blurBad: string[] = [];
for (const t of themes) for (const mode of ['light', 'dark']) {
  const tokens = (await import(path.join(dir, t, mode + '.tokens.ts'))).default;
  const blur = tokens?.color?.blur ?? tokens?.blur ?? {};
  for (const [k, v] of Object.entries<any>(blur)) {
    const value = typeof v === 'string' ? v : v?.$value;
    if (typeof value === 'string' && value.includes(';')) blurBad.push(t + ' ' + mode + ' blur.' + k + ' = ' + value);
  }
}
assert.deepEqual(blurBad, [], 'blur tokens with a stray ";":\n' + blurBad.join('\n'));

// 2. unique ids
const seen = new Map<string, string>();
const dupes: string[] = [];
for (const t of themes) for (const mode of ['light', 'dark']) {
  const id = (await import(path.join(dir, t, mode + '.tokens.ts'))).default?.id;
  assert.equal(typeof id, 'string', t + ' ' + mode + ': no token id');
  const where = t + '/' + mode;
  if (seen.has(id)) dupes.push(id + ' used by ' + seen.get(id) + ' and ' + where);
  else seen.set(id, where);
}
assert.deepEqual(dupes, [], 'duplicate theme token ids:\n' + dupes.join('\n'));

// 3. alpha-aware glass contrast
const targets = { ink: GLASS_INK_MIN_CONTRAST + 2.5, mutedInk: GLASS_MUTED_MIN_CONTRAST + 1, accent: GLASS_ACCENT_MIN_CONTRAST } as const;
const failures: string[] = [];
const table: string[] = [];
let pairs = 0;
for (const t of themes) for (const mode of ['light', 'dark'] as const) {
  const tokens = (await import(path.join(dir, t, mode + '.tokens.ts'))).default;
  const s = glassSurface(makeMuiTheme({}, tokens, mode));
  pairs += 1;
  const row = [t + ' ' + mode, s.glass.bgcolor];
  for (const key of ['ink', 'mutedInk', 'accent'] as const) {
    const c = glassContrast(s[key], s.glass.bgcolor);
    row.push(key + ' ' + c.overBlack.toFixed(2) + '/' + c.overWhite.toFixed(2));
    if (c.worst < targets[key] - 1e-6) {
      failures.push(t + ' ' + mode + ' ' + key + ' ' + s[key] + ' on ' + s.glass.bgcolor + ': black ' + c.overBlack.toFixed(2) + ', white ' + c.overWhite.toFixed(2) + ' < ' + targets[key]);
    }
  }
  table.push(row.join(' | '));
}
assert.equal(pairs, 16);
assert.deepEqual(failures, [], 'glass contrast below target on the worst-case media:\n' + failures.join('\n'));
console.log(table.join('\n'));
console.log('themeGlassContrast: ok (blur tokens clean, ' + seen.size + ' unique ids, ' + pairs + ' glass pairs)');
