// guiState.ts readGuiRecord / reconcileGuiRecord: not knowing is not knowing it is absent.
// Only a confirmed absence (readConfirmed -> undefined, the monad's 404) may initialize the stored `gui` record. A failed
// read, a closed answer, a record this session cannot open, a malformed one and a newer version all HOLD: the stored
// record is kept and nothing is written (the hook writes only on 'seed', and on a change after 'apply').
import assert from 'node:assert/strict';
import {
  defaultGuiState, GUI_STATE_PATH, guiReadMayInitialize, guiReadRetryable, importSelfKey, openWithKey, readGuiRecord,
  reconcileGuiRecord, sealWithKey, type GuiStateV1, type SelfSealed,
} from '../src/core/session/guiState';

const KEY = await importSelfKey('ab'.repeat(32));
const OTHER = await importSelfKey('cd'.repeat(32));
const device: GuiStateV1 = { ...defaultGuiState(), theme: { id: 'device-theme', mode: 'light' }, layout: { corner: 'top-left', brand: null, bars: {} } };
const saved: GuiStateV1 = { ...defaultGuiState(), theme: { id: 'saved-theme', mode: 'dark' }, layout: { corner: 'bottom-right', brand: null, bars: {} } };

type Reads = Record<string, () => Promise<unknown>>;
// a session whose reads answer from `reads`; any path not listed is a confirmed absence
const io = (reads: Reads, key = KEY) => {
  const asked: string[] = [];
  return {
    asked,
    readConfirmed: async (p: string) => { asked.push(p); return reads[p] ? reads[p]() : undefined; },
    openForSelf: (x: SelfSealed) => openWithKey(key, x),
  };
};
const fail = (code: string) => async () => { throw Object.assign(new Error(code), { code }); };
const sealed = (v: unknown) => sealWithKey(KEY, v);

let n = 0;
const check = async (name: string, fn: () => Promise<void>) => { await fn(); n += 1; console.log(`ok  ${name}`); };

// ---- what one read establishes ----
await check('a stored v1 record is a value', async () => {
  const o = await readGuiRecord(io({ [GUI_STATE_PATH]: async () => sealed(saved) }));
  assert.equal(o.kind, 'value');
  if (o.kind === 'value') assert.equal(o.state.theme.id, 'saved-theme');
});
await check('404 (undefined) is the one confirmed absence', async () => {
  const o = await readGuiRecord(io({}));
  assert.deepEqual(o, { kind: 'absent' });
  assert.equal(guiReadMayInitialize(o), true);
});
const holds: Array<[string, Reads, (KeyLike?: CryptoKey) => CryptoKey | undefined, string]> = [
  ['a network failure is transport', { [GUI_STATE_PATH]: fail('NETWORK_ERROR') }, () => undefined, 'transport'],
  ['a 5xx is transport', { [GUI_STATE_PATH]: fail('HTTP_500') }, () => undefined, 'transport'],
  ['an HTML 200 / non-JSON answer is transport', { [GUI_STATE_PATH]: fail('INVALID_JSON') }, () => undefined, 'transport'],
  ['a closed disclosure (null) is closed, not absent', { [GUI_STATE_PATH]: async () => null }, () => undefined, 'closed'],
  ['a record sealed with another key is undecryptable', { [GUI_STATE_PATH]: async () => sealed(saved) }, () => OTHER, 'undecryptable'],
  ['a plain (unsealed) object is malformed', { [GUI_STATE_PATH]: async () => ({ theme: { id: 'x' } }) }, () => undefined, 'malformed'],
  ['a string is malformed', { [GUI_STATE_PATH]: async () => 'hello' }, () => undefined, 'malformed'],
  ['a sealed non-object is malformed', { [GUI_STATE_PATH]: async () => sealed(42) }, () => undefined, 'malformed'],
  ['a newer schema is unknown-version', { [GUI_STATE_PATH]: async () => sealed({ v: 2, theme: { id: 'future' } }) }, () => undefined, 'unknown-version'],
];
for (const [name, reads, key, kind] of holds) {
  await check(name, async () => {
    const o = await readGuiRecord(io(reads, key() ?? KEY));
    assert.equal(o.kind, kind);
    assert.equal(guiReadMayInitialize(o), false, `${kind} must never initialize`);
    assert.equal(guiReadRetryable(o), kind === 'transport', 'only a failed read is worth repeating');
  });
}

// ---- the decision: only confirmed absence seeds (the only write path) ----
for (const [name, reads, key, kind] of holds) {
  await check(`hold, no write: ${name}`, async () => {
    const s = io({ ...reads, 'profile.theme.id': async () => 'legacy' }, key() ?? KEY);
    const r = await reconcileGuiRecord(s, device);
    assert.equal(r.action, 'hold');
    assert.equal(r.outcome.kind, kind);
    if (r.action === 'hold') assert.equal(r.retry, kind === 'transport');
    assert.deepEqual(s.asked, [GUI_STATE_PATH], 'held: not even the legacy theme is consulted');
  });
}
await check('a stored value is applied (merged over the device), no seed', async () => {
  const r = await reconcileGuiRecord(io({ [GUI_STATE_PATH]: async () => sealed(saved) }), device);
  assert.equal(r.action, 'apply');
  if (r.action === 'apply') { assert.equal(r.state.theme.id, 'saved-theme'); assert.equal(r.state.layout.corner, 'bottom-right'); }
});
await check('confirmed absent with nothing legacy: seed from the device', async () => {
  const r = await reconcileGuiRecord(io({}), device);
  assert.equal(r.action, 'seed');
});
await check('confirmed absent with a legacy profile.theme: apply it, no seed', async () => {
  const r = await reconcileGuiRecord(io({ 'profile.theme.id': async () => 'legacy', 'profile.theme.mode': async () => 'dark' }), device);
  assert.equal(r.action, 'apply');
  if (r.action === 'apply') { assert.equal(r.state.theme.id, 'legacy'); assert.equal(r.state.theme.mode, 'dark'); }
});
await check('confirmed absent, the legacy read fails: still seed (the gui record is known absent)', async () => {
  const r = await reconcileGuiRecord(io({ 'profile.theme.id': fail('NETWORK_ERROR') }), device);
  assert.equal(r.action, 'seed');
});
await check('a stored record without a theme id takes the legacy theme, keeps its layout', async () => {
  const noTheme = { ...saved, theme: { id: null, mode: null } };
  const r = await reconcileGuiRecord(io({ [GUI_STATE_PATH]: async () => sealed(noTheme), 'profile.theme.id': async () => 'legacy' }), device);
  assert.equal(r.action, 'apply');
  if (r.action === 'apply') { assert.equal(r.state.theme.id, 'legacy'); assert.equal(r.state.layout.corner, 'bottom-right'); }
});

console.log(`guiStateRead: ${n} checks ok`);
