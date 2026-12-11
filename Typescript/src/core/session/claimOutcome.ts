// A claim whose answer never arrived has an UNKNOWN outcome, not a failed one.
//
// TIMEOUT / NETWORK_ERROR on a claim means the request may well have landed: the server verified the proof and saved
// the claim, and only the answer was lost (a slow server, a dropped connection). Reporting that as a failure tells the
// person their name is not theirs when it is, and a second Claim then answers NAMESPACE_TAKEN, about their own name.
//
// So the outcome is asked for instead, with the SAME identity: signIn proves the same key the claim was bound to.
//   - signIn opens            -> the claim landed: it is a success.
//   - CLAIM_NOT_FOUND         -> it did not land (yet): after the waits, claim once more.
//   - CLAIM_VERIFICATION_FAILED -> the name is held, by another key: NAMESPACE_TAKEN.
//   - still no answer         -> CLAIM_UNCONFIRMED: "we could not confirm it", never a false "failed".
// Nothing here weakens the claim: every success is the server accepting a proof of this identity's own key.

export type ClaimStage = 'claiming' | 'confirming';

/** The errors that say "no answer arrived" rather than "the server said no". */
export const UNKNOWN_OUTCOME_CODES: ReadonlySet<string> = new Set(['TIMEOUT', 'NETWORK_ERROR']);

/** The name is held by a key that is not this identity's (signIn's answer for a foreign claim). */
const HELD_BY_ANOTHER_KEY = 'CLAIM_VERIFICATION_FAILED';

export type ClaimReconcileDeps<R> = {
  claim: () => Promise<R>;
  signIn: () => Promise<R>;
  /** Waits (ms) before each signIn that asks for the outcome: the server may still be finishing the claim. */
  waits?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
  onStage?: (stage: ClaimStage) => void;
};

export const DEFAULT_CONFIRM_WAITS: readonly number[] = [0, 1500, 4000];

const codeOf = (cause: unknown): string => (cause instanceof Error ? cause.message : String(cause ?? ''));
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function claimWithReconcile<R>(deps: ClaimReconcileDeps<R>): Promise<R> {
  const sleep = deps.sleep ?? defaultSleep;
  deps.onStage?.('claiming');
  try {
    return await deps.claim();
  } catch (first) {
    if (!UNKNOWN_OUTCOME_CODES.has(codeOf(first))) throw first;
  }

  // the answer was lost: ask, with the same identity, whether the claim landed
  deps.onStage?.('confirming');
  let notFound = false;
  for (const ms of deps.waits ?? DEFAULT_CONFIRM_WAITS) {
    if (ms > 0) await sleep(ms);
    try {
      return await deps.signIn();
    } catch (cause) {
      const code = codeOf(cause);
      if (code === 'CLAIM_NOT_FOUND') { notFound = true; continue; }
      if (UNKNOWN_OUTCOME_CODES.has(code)) continue;
      if (code === HELD_BY_ANOTHER_KEY) throw new Error('NAMESPACE_TAKEN');
      throw cause;
    }
  }
  if (!notFound) throw new Error('CLAIM_UNCONFIRMED');

  // it did not land: claim once more (if it lands as ours in the meantime, signIn confirms it)
  deps.onStage?.('claiming');
  try {
    return await deps.claim();
  } catch (cause) {
    const code = codeOf(cause);
    if (code === 'NAMESPACE_TAKEN') {
      try { return await deps.signIn(); } catch { throw cause; }
    }
    if (UNKNOWN_OUTCOME_CODES.has(code)) throw new Error('CLAIM_UNCONFIRMED');
    throw cause;
  }
}
