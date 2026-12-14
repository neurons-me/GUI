// The .GUI state in the .me session against a DISPOSABLE monad (GRO-43). Not part of test:runtime. Without one it skips.
//
//   (from modules/monad/Typescript, with this.me >= 5.1.0 resolvable)
//   tsx ../../../packages/GUI/Typescript/tests/port-namespace/monad-disposable.mts 18343 gro43-test.local <seed> .
//   GUISTATE_MONAD=http://127.0.0.1:18343 GUISTATE_ROOT=gro43-test.local npx tsx tests/guiState.live.test.ts
//
// What it pins: (1) the old theme write (writeSyncedThemePreference -> writeMeValue) stays on the tab's kernel and does
// NOT survive logout (the reason it was replaced); (2) a secret-scope ("_") write is refused by the monad; (3) the sealed
// `gui` blob written with signAndWrite comes back to the owner on a fresh session (replay and readConfirmed) and opens
// with its own key, while the ledger holds ciphertext only.
import { createCleakerSession } from '../src/core/session/createCleakerSession';
import { writeSyncedThemePreference, readSyncedThemePreference } from '../src/core/session/createSeedSession';
import { GUI_STATE_PATH, isSelfSealed, parseGuiState, defaultGuiState } from '../src/core/session/guiState';

const O = process.env.GUISTATE_MONAD, ROOT = process.env.GUISTATE_ROOT;
if (!O || !ROOT) { console.log('guiState.live: skipped (set GUISTATE_MONAD, GUISTATE_ROOT; see the header)'); process.exit(0); }
let failed = 0;
const check = (n: string, ok: boolean, detail = '') => { if (!ok) failed += 1; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (detail ? '  — ' + detail : '')); };
const tag = Math.random().toString(36).slice(2, 8);
const username = 'gui-' + tag, password = 'pw-' + tag + '-horse';
const mk = () => createCleakerSession({ username, password, namespace: ROOT, transportOrigin: O } as any) as any;
const ns = username + '.' + ROOT;

const s1 = mk();
await s1.claimAndOpen(ns);
writeSyncedThemePreference(s1.me, 'neurons', 'dark');
check('1a. the old theme write is on the tab kernel', readSyncedThemePreference(s1.me).themeId === 'neurons');
check('1b. ... and never reached the monad', (await s1.readConfirmed('profile.theme.id')) === undefined);
const sec = await s1.write('vault', { x: 1 }, { body: { operator: '_' } }).then(() => 'accepted', (e: any) => String(e?.message || e));
check('2. a secret-scope write is refused by the monad', /SECRET_SCOPE_LOCAL_ONLY/.test(sec), sec.slice(0, 80));
const state = { ...defaultGuiState(), theme: { id: 'neurons', mode: 'dark' as const }, layout: { corner: 'bottom-right' as const, brand: 'top-left' as const, bars: { left: 'on' } }, shell: { stage: 'collapsed' as const } };
await s1.signAndWrite(GUI_STATE_PATH, await s1.sealForSelf(state));
s1.logout();

const s2 = mk();
await s2.open(ns);
check('1c. the old theme write did not survive logout', readSyncedThemePreference(s2.me).themeId === null);
const replayed = s2.read(GUI_STATE_PATH);
check('3a. the sealed blob replays into the fresh session', isSelfSealed(replayed));
const confirmed = await s2.readConfirmed(GUI_STATE_PATH);
check('3b. readConfirmed answers ciphertext only', isSelfSealed(confirmed) && !JSON.stringify(confirmed).includes('bottom-right'));
const opened = parseGuiState(await s2.openForSelf(confirmed)).state;
check('3c. the owner opens it: theme + corner + stage restored', opened?.theme.id === 'neurons' && opened?.layout.corner === 'bottom-right' && opened?.shell.stage === 'collapsed', JSON.stringify(opened));
const other = createCleakerSession({ username: 'mallory-' + tag, password: 'x-' + tag, namespace: ROOT, transportOrigin: O } as any) as any;
const refused = await other.openForSelf(confirmed).then(() => false, () => true);
check('3d. another identity cannot open it', refused);
s2.logout();
console.log(failed ? 'guiState.live: ' + failed + ' FAILED' : 'guiState.live: ok');
process.exit(failed ? 1 : 0);
