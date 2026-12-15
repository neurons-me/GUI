// detectCleakerExtension: the page asks the extension (chrome.runtime.sendMessage) whether it is here. Fakes stand in for chrome.runtime.
import assert from 'node:assert/strict';
import {
  CLEAKER_EXTENSION_DEV_ID,
  CLEAKER_EXTENSION_INSTALL_URL,
  detectCleakerExtension,
  parseDetected,
  type ChromeRuntimeLike,
} from '../src/core/extension/detectCleakerExtension';

const answer = { protocol: 'cleaker-ext/1', type: 'detected', installed: true, version: '0.1.0' };
const runtime = (reply: (id: string, msg: unknown, cb: (r?: unknown) => void, rt: ChromeRuntimeLike) => void): ChromeRuntimeLike & { calls: Array<{ id: string; msg: unknown }> } => {
  const rt: ChromeRuntimeLike & { calls: Array<{ id: string; msg: unknown }> } = {
    calls: [],
    lastError: null,
    sendMessage(id, msg, cb) { rt.calls.push({ id, msg }); reply(id, msg, cb, rt); },
  };
  return rt;
};

async function main() {
  // the dev id and the install page are what the docs say
  assert.equal(CLEAKER_EXTENSION_DEV_ID, 'kpekljmhlpcemeogdonopojgpkcmikfb');
  assert.equal(CLEAKER_EXTENSION_INSTALL_URL, 'https://github.com/neurons-me/Cleaker/tree/main/Extension');

  // 1. installed: asks the id with exactly the detect message; reads installed, version, protocol
  const ok = runtime((_i, _m, cb) => cb(answer));
  assert.deepEqual(await detectCleakerExtension({ runtime: ok }), { installed: true, version: '0.1.0', protocol: 'cleaker-ext/1' });
  assert.equal(ok.calls[0].id, CLEAKER_EXTENSION_DEV_ID);
  assert.deepEqual(ok.calls[0].msg, { protocol: 'cleaker-ext/1', type: 'detect' });

  // 2. a configured id is the one asked; a malformed id is never sent
  const other = runtime((_i, _m, cb) => cb(answer));
  const id = 'a'.repeat(32);
  assert.equal((await detectCleakerExtension({ runtime: other, extensionId: id })).installed, true);
  assert.equal(other.calls[0].id, id);
  const bad = runtime((_i, _m, cb) => cb(answer));
  assert.deepEqual(await detectCleakerExtension({ runtime: bad, extensionId: 'not-an-id' }), { installed: false, reason: 'unsupported' });
  assert.equal(bad.calls.length, 0);

  // 3. no chrome.runtime (a page no extension lists, Firefox, Safari, node) or no sendMessage: not detected, no throw
  assert.deepEqual(await detectCleakerExtension({ runtime: null }), { installed: false, reason: 'unsupported' });
  assert.deepEqual(await detectCleakerExtension({ runtime: {} }), { installed: false, reason: 'unsupported' });
  assert.deepEqual(await detectCleakerExtension(), { installed: false, reason: 'unsupported' }); // node: no chrome global

  // 4. the extension is not installed: Chrome calls back with lastError ("Could not establish connection")
  const missing = runtime((_i, _m, cb, rt) => { rt.lastError = { message: 'Could not establish connection. Receiving end does not exist.' }; cb(undefined); });
  assert.deepEqual(await detectCleakerExtension({ runtime: missing }), { installed: false, reason: 'no-answer' });

  // 5. silence: times out
  const silent = runtime(() => {});
  const t0 = Date.now();
  assert.deepEqual(await detectCleakerExtension({ runtime: silent, timeoutMs: 40 }), { installed: false, reason: 'timeout' });
  assert.ok(Date.now() - t0 >= 35 && Date.now() - t0 < 1000);

  // 6. a late answer after the timeout changes nothing; a throw in sendMessage is "error"
  let late: ((r?: unknown) => void) | null = null;
  const slow = runtime((_i, _m, cb) => { late = cb; });
  assert.equal((await detectCleakerExtension({ runtime: slow, timeoutMs: 20 })).installed, false);
  late!(answer);
  const boom = runtime(() => { throw new Error('boom'); });
  assert.deepEqual(await detectCleakerExtension({ runtime: boom }), { installed: false, reason: 'error' });

  // 7. only the extension's exact shape counts
  assert.equal(parseDetected(answer).installed, true);
  for (const wrong of [
    undefined, null, 'detected', 1,
    { ...answer, protocol: 'cleaker-ext/2' },
    { ...answer, type: 'error' },
    { ...answer, installed: false },
    { ...answer, installed: 'yes' },
    { ...answer, version: '' },
    { ...answer, version: 1 },
    { protocol: 'cleaker-ext/1', type: 'error', error: 'INVALID_MESSAGE' },
  ]) assert.equal(parseDetected(wrong).installed, false, JSON.stringify(wrong));
  assert.deepEqual(parseDetected(undefined), { installed: false, reason: 'no-answer' });
  assert.deepEqual(parseDetected({ ...answer, version: 1 }), { installed: false, reason: 'invalid-answer' });

  // 8. extra fields in the answer (tier, cleaked, an identity) are not carried into what the page keeps
  const rich = runtime((_i, _m, cb) => cb({ ...answer, tier: 'extension', cleaked: true, identity: { namespace: 'x' } }));
  assert.deepEqual(await detectCleakerExtension({ runtime: rich }), { installed: true, version: '0.1.0', protocol: 'cleaker-ext/1' });

  console.log('cleakerExtensionDetect: ok');
}
main().catch((e) => { console.error(e); process.exit(1); });

