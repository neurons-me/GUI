// The monad's side of a lost claim answer: the SAME claim asked again by the same proven key is answered with the
// claim that exists (200, alreadyClaimed), nothing written; any other key still gets NAMESPACE_TAKEN. LIVE: a
// disposable ledger running monad source with idempotent claims.
//
//   CLAIM_LEDGER=http://127.0.0.1:18441 CLAIM_ROOT=claimtest.local npx tsx tests/claimRepeat.live.test.ts
import { createCleakerSession } from '../src/core/session/createCleakerSession';

const LEDGER = process.env.CLAIM_LEDGER, ROOT = process.env.CLAIM_ROOT;
if (!LEDGER || !ROOT) { console.log('claimRepeat.live: skipped (set CLAIM_LEDGER, CLAIM_ROOT)'); process.exit(0); }

const results: boolean[] = [];
const check = (name: string, ok: boolean, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`); };
const tag = Math.random().toString(36).slice(2, 7);
const isClaim = (url: string, init?: RequestInit) => String(init?.method || 'GET').toUpperCase() === 'POST' && /\/me\/kernel:claim\//.test(url);
const session = (o: Record<string, unknown>) => createCleakerSession({ namespace: ROOT, transportOrigin: LEDGER, ...o } as any) as any;

// records every claim request the client sends (url + body), passing it through unchanged
function recording() {
  const sent: Array<{ url: string; body: string; headers: Record<string, string> }> = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (isClaim(url, init)) sent.push({ url, body: String(init?.body || ''), headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    return fetch(input, init);
  }) as typeof fetch;
  return { fetchImpl, sent };
}
const post = (c: { url: string; body: string; headers: Record<string, string> }, body = c.body) =>
  fetch(c.url, { method: 'POST', headers: { ...c.headers, 'content-type': 'application/json' }, body }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) as any }));

async function main() {
  // 1. a normal claim, recorded
  const ana = recording();
  const sA = session({ username: `ana-${tag}`, password: `pa-${tag}-horse`, fetchImpl: ana.fetchImpl });
  await sA.claimAndOpen(`ana-${tag}.${ROOT}`);
  check('first claim lands (201)', ana.sent.length === 1 && !!sA.identityHash);
  const first = ana.sent[0];

  // 2. the same request again (what a client sends when the first answer never arrived): the claim that exists
  const again = await post(first);
  check('the same proven key asking again -> 200, alreadyClaimed', again.status === 200 && JSON.stringify(again.json).includes('"alreadyClaimed":true'), `${again.status}`);
  check('...with the same identity it already had', JSON.stringify(again.json).includes(sA.identityHash));

  // 3. a fresh proof from the same identity (the client's own retry, not a byte replay): also the claim that exists
  const retry = recording();
  const sA2 = session({ username: `ana-${tag}`, password: `pa-${tag}-horse`, fetchImpl: retry.fetchImpl });
  let retried: any = null;
  try { await sA2.claim(`ana-${tag}.${ROOT}`); retried = 'ok'; } catch (e: any) { retried = String(e?.code || e?.message); }
  check('a new claim by the same credentials succeeds instead of NAMESPACE_TAKEN', retried === 'ok', retried);
  check('...and it is the same identity', sA2.identityHash === sA.identityHash);

  // 4. another key, same name: still taken
  const sB = session({ username: `ana-${tag}`, password: `other-${tag}-secret` });
  let taken = '';
  try { await sB.claim(`ana-${tag}.${ROOT}`); taken = 'succeeded'; } catch (e: any) { taken = String(e?.code || e?.message); }
  check('another key -> NAMESPACE_TAKEN (unchanged)', /NAMESPACE_TAKEN/.test(taken), taken);

  // 5. the owner still signs in afterwards, nothing was re-issued under them
  const sC = session({ username: `ana-${tag}`, password: `pa-${tag}-horse` });
  let opened = '';
  try { await sC.open(`ana-${tag}.${ROOT}`); opened = 'ok'; } catch (e: any) { opened = String(e?.code || e?.message); }
  check('the owner signs in afterwards', opened === 'ok' && sC.identityHash === sA.identityHash, opened);

  const failed = results.filter((x) => !x).length;
  console.log(`\nclaimRepeat.live: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
