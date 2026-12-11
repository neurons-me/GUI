// A claim whose ANSWER is lost (the server saves it, the browser never hears back: what a slow cleaker.me did to
// pacoportilla on 2026-12-10) must end as a success when the name is this identity's, as NAMESPACE_TAKEN when another
// key holds it, and as CLAIM_UNCONFIRMED when nothing answers -- never as a false "failed". LIVE: a disposable ledger.
//
//   CLAIM_LEDGER=http://127.0.0.1:18441 CLAIM_ROOT=claimtest.local npx tsx tests/claimLostAnswer.live.test.ts
import { createCleakerSession } from '../src/core/session/createCleakerSession';

const LEDGER = process.env.CLAIM_LEDGER, ROOT = process.env.CLAIM_ROOT;
if (!LEDGER || !ROOT) { console.log('claimLostAnswer.live: skipped (set CLAIM_LEDGER, CLAIM_ROOT)'); process.exit(0); }

const results: boolean[] = [];
const check = (name: string, ok: boolean, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`); };
const attempt = async <T,>(fn: () => Promise<T>) => { try { return { ok: true as const, value: await fn() }; } catch (e: any) { return { ok: false as const, code: String(e?.code || e?.message || '') }; } };
const tag = Math.random().toString(36).slice(2, 7);
const isClaim = (url: string, init?: RequestInit) => String(init?.method || 'GET').toUpperCase() === 'POST' && /\/me\/kernel:claim\//.test(url);

// The claim request reaches the server (it saves the claim) but its answer is withheld until the client gives up.
function losingFirstClaimAnswer() {
  let lost = 0;
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    if (isClaim(url, init) && lost === 0) {
      lost++;
      const { signal, ...rest } = init || {};
      await fetch(url, rest);                                    // the server does the work...
      return new Promise<Response>((_, reject) => {               // ...and the answer never arrives
        const abort = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (signal?.aborted) abort(); else signal?.addEventListener('abort', abort);
      });
    }
    return fetch(input, init);
  }) as typeof fetch;
  return { fetchImpl, lost: () => lost };
}
const session = (o: Record<string, unknown>) => createCleakerSession({ namespace: ROOT, transportOrigin: LEDGER, ...o } as any) as any;

async function main() {
  // 1. the answer is lost, the claim landed: it is reported as what it is, a success, and the name opens
  const ana = losingFirstClaimAnswer();
  const sA = session({ username: `ana-${tag}`, password: `pa-${tag}-horse`, fetchImpl: ana.fetchImpl });
  const t0 = Date.now();
  const a = await attempt(() => sA.claimAndOpen(`ana-${tag}.${ROOT}`));
  check('lost answer, claim landed -> success (not CLAIM TIMEOUT)', a.ok && ana.lost() === 1, a.ok ? `${Math.round((Date.now() - t0) / 1000)} s` : (a as any).code);
  check('the session holds the name it claimed', sA.semanticNamespace === `ana-${tag}.${ROOT}` && !!sA.identityHash);
  const again = session({ username: `ana-${tag}`, password: `pa-${tag}-horse` });
  const open = await attempt(() => again.open(`ana-${tag}.${ROOT}`));
  check('the same credentials sign in afterwards (it really is on the server)', open.ok, open.ok ? '' : (open as any).code);

  // 2. the name is someone else's and the answer is lost: NAMESPACE_TAKEN, from the server's own check of the key
  const bob = losingFirstClaimAnswer();
  const sB = session({ username: `ana-${tag}`, password: `another-${tag}-secret`, fetchImpl: bob.fetchImpl });
  const b = await attempt(() => sB.claimAndOpen(`ana-${tag}.${ROOT}`));
  check('lost answer, name held by another key -> NAMESPACE_TAKEN', !b.ok && /NAMESPACE_TAKEN/.test((b as any).code), (b as any).code || 'succeeded');

  // 3. a plain claim of a taken name (answer arrives) is unchanged: NAMESPACE_TAKEN
  const sC = session({ username: `ana-${tag}`, password: `third-${tag}-secret` });
  const c = await attempt(() => sC.claimAndOpen(`ana-${tag}.${ROOT}`));
  check('answer arrives, name taken -> NAMESPACE_TAKEN (unchanged)', !c.ok && /NAMESPACE_TAKEN/.test((c as any).code), (c as any).code || 'succeeded');

  // 4. a normal claim (answer arrives) is unchanged
  const sD = session({ username: `dan-${tag}`, password: `pd-${tag}-horse` });
  const d = await attempt(() => sD.claimAndOpen(`dan-${tag}.${ROOT}`));
  check('normal claim -> success (unchanged)', d.ok, d.ok ? '' : (d as any).code);

  // 5. nothing answers at all: CLAIM_UNCONFIRMED, never "failed"
  const down = (async () => { throw new TypeError('fetch failed'); }) as typeof fetch;
  const sE = session({ username: `eve-${tag}`, password: `pe-${tag}-horse`, fetchImpl: down });
  const e = await attempt(() => sE.claimAndOpen(`eve-${tag}.${ROOT}`));
  check('no answer at all -> CLAIM_UNCONFIRMED', !e.ok && /CLAIM_UNCONFIRMED/.test((e as any).code), (e as any).code || 'succeeded');

  const failed = results.filter((x) => !x).length;
  console.log(`\nclaimLostAnswer.live: ${results.length - failed}/${results.length} passed`);
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
