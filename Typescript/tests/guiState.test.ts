// guiState.ts: the .GUI state's schema v1 (defaults, parse, an unknown higher version ignored), merge, the loop guard's
// key, the identity-scoped device cache and the sealing to oneself.
import assert from 'node:assert/strict';
import {
  defaultGuiState, guiCacheKey, guiStateKey, importSelfKey, isSelfSealed, mergeGuiState, openWithKey, parseGuiState,
  readGuiCache, sameGuiState, sealWithKey, storedStage, writeGuiCache,
} from '../src/core/session/guiState';

const d = defaultGuiState();
assert.equal(d.v, 1);
assert.equal(d.shell.stage, 'railview', 'nothing stored: the signed-in tree opens');
assert.equal(storedStage('expanded'), 'railview');
assert.equal(storedStage('collapsed'), 'collapsed');
assert.equal(storedStage(undefined), 'railview');

// parse: defaults filled, junk dropped, unknown higher version ignored
assert.deepEqual(parseGuiState(null), { state: null, unknownVersion: false });
assert.deepEqual(parseGuiState({ v: 2, theme: { id: 'x' } }), { state: null, unknownVersion: true });
const p = parseGuiState({ v: 1, theme: { id: 'neurons', mode: 'dark' }, layout: { corner: 'bottom-right', brand: 'nowhere', bars: { left: 'on', top: 'bogus' } }, shell: { stage: 'expanded' } }).state!;
assert.equal(p.theme.id, 'neurons');
assert.equal(p.theme.mode, 'dark');
assert.equal(p.layout.corner, 'bottom-right');
assert.equal(p.layout.brand, null, 'an unknown corner is dropped');
assert.deepEqual(p.layout.bars, { left: 'on' }, 'an unknown bar mode is dropped');
assert.equal(p.shell.stage, 'railview', 'expanded is stored as railview');
assert.equal(parseGuiState({ theme: { id: 'a' } }).state!.theme.id, 'a', 'a missing v reads as v1');

// merge: the stored side wins where it says something
const device = { ...d, theme: { id: 'local', mode: 'light' as const }, layout: { corner: 'top-left' as const, brand: 'top-right' as const, bars: { left: 'on', right: 'off' } } };
const m = mergeGuiState(device, { ...d, theme: { id: 'synced', mode: null }, layout: { corner: 'bottom-left', brand: null, bars: { left: 'off' } }, shell: { stage: 'collapsed' } });
assert.equal(m.theme.id, 'synced');
assert.equal(m.theme.mode, 'light', 'a null leaves the device value');
assert.equal(m.layout.corner, 'bottom-left');
assert.equal(m.layout.brand, 'top-right');
assert.deepEqual(m.layout.bars, { left: 'off', right: 'off' });
assert.equal(m.shell.stage, 'collapsed');
assert.equal(mergeGuiState(device, null), device);

// the loop guard's key: stable across bar order
assert.ok(sameGuiState({ ...d, layout: { ...d.layout, bars: { a: 'on', b: 'off' } } }, { ...d, layout: { ...d.layout, bars: { b: 'off', a: 'on' } } }));
assert.notEqual(guiStateKey(d), guiStateKey({ ...d, shell: { stage: 'collapsed' } }));

// identity-scoped cache: another identity on the device never reads it
const mem = new Map<string, string>();
const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } as unknown as Storage;
writeGuiCache('hashA', m, st);
assert.equal(readGuiCache('hashA', st)!.layout.corner, 'bottom-left');
assert.equal(readGuiCache('hashB', st), null);
assert.equal(readGuiCache(null, st), null);
assert.ok(mem.has(guiCacheKey('hashA')));

// sealing to oneself: round-trip with the same seed, refused with another, ciphertext only
const key = await importSelfKey('ab'.repeat(32));
const env = await sealWithKey(key, m);
assert.ok(isSelfSealed(env));
assert.ok(!JSON.stringify(env).includes('bottom-left'), 'the envelope carries no plaintext');
assert.deepEqual(await openWithKey(await importSelfKey('ab'.repeat(32)), env), m);
await assert.rejects(openWithKey(await importSelfKey('cd'.repeat(32)), env));
console.log('guiState: ok');
