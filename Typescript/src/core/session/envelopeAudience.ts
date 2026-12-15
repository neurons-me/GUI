// envelopeAudience.ts — who can open an audience envelope, read from the envelope itself (GRO-46, the chains view).
//
// An AudienceEnvelopeV1 (this.me src/audience.ts) carries its key tree in clear: OR / AND nodes whose leaves are the
// members' identityHash. Its minimal coalitions can therefore be computed by anyone who can read the row, with no key.
// this.me does not export its coalitionsOf, so it is re-implemented here, rule for rule:
//   leaf = {{k}};  OR = absorb(union of the children);  AND = absorb(pairwise unions of the children)
//   absorb = dedupe + sort each coalition, sort (by size, then lexicographic), drop any coalition that holds a kept one.
// The envelope's own id is then checked exactly as openAudience checks it before opening:
//   keccak256("this.me/audience:v1::" + JSON.stringify(coalitions)) === envelope.audience
// An envelope whose tree does not hash to its id is reported as such, never drawn as an audience.
//
// What this module never does: open anything, or tell a reader more than the caller decides to show. Whether a reader
// may see a formula (members only, in the chains view) is the caller's rule, not this module's.
import sha3 from 'js-sha3';

const { keccak256 } = sha3;
const AUDIENCE_ID_DOMAIN = 'this.me/audience:v1::';

export type EnvelopeNode = { leaf: string; wrapped?: unknown } | { or: EnvelopeNode[] } | { and: EnvelopeNode[] };
export type EnvelopeLike = { version: 1; audience: string; epoch: number; ciphertext: unknown; tree: EnvelopeNode };

/** Same shape test addressRead.ts uses for a sealed read: an audience envelope, not any object with a "sealed" field. */
export function isEnvelopeValue(value: unknown): value is EnvelopeLike {
  const v = value as any;
  return !!v && typeof v === 'object' && v.version === 1 && typeof v.audience === 'string' && 'ciphertext' in v && 'tree' in v;
}

/** The GUI's own sealed-to-self blob (guiState.ts sealForSelf): no audience, only its owner opens it. */
export function isSelfSealedValue(value: unknown): boolean {
  const v = value as any;
  return !!v && typeof v === 'object' && typeof v.sealed === 'string' && typeof v.ct === 'string' && !('tree' in v);
}

function compareCoalitions(a: string[], b: string[]): number {
  if (a.length !== b.length) return a.length - b.length;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

function absorb(coalitions: string[][]): string[][] {
  const sorted = coalitions.map((c) => [...new Set(c)].sort()).sort(compareCoalitions);
  const kept: string[][] = [];
  for (const c of sorted) {
    if (!kept.some((k) => k.every((id) => c.includes(id)))) kept.push(c);
  }
  return kept;
}

/** min(A) of an envelope tree. Throws on a malformed tree (a leaf that is not a string, an empty AND, an unknown node). */
export function coalitionsOfTree(node: EnvelopeNode | null): string[][] {
  if (node === null) return [];
  const n = node as any;
  if (!n || typeof n !== 'object') throw new Error('Malformed audience node.');
  if (Array.isArray(n.or)) return absorb(n.or.flatMap((child: EnvelopeNode) => coalitionsOfTree(child)));
  if (Array.isArray(n.and)) {
    if (n.and.length === 0) throw new Error('Malformed audience node.');
    return n.and
      .map((child: EnvelopeNode) => coalitionsOfTree(child))
      .reduce((acc: string[][], next: string[][]) => absorb(acc.flatMap((x) => next.map((y) => [...x, ...y]))));
  }
  if (typeof n.leaf !== 'string') throw new Error('Malformed audience node.');
  return [[n.leaf]];
}

/** The minimal coalitions of an envelope (who, together, can open it). */
export function coalitionsOfEnvelope(envelope: EnvelopeLike): string[][] {
  return coalitionsOfTree(envelope.tree);
}

/** this.me's audience id of a canonical coalition list. */
export function audienceIdOf(coalitions: ReadonlyArray<ReadonlyArray<string>>): string {
  return keccak256(AUDIENCE_ID_DOMAIN + JSON.stringify(coalitions));
}

export type EnvelopeAudience =
  | { ok: true; audienceId: string; epoch: number; coalitions: string[][]; members: string[] }
  | { ok: false; reason: 'NOT_AN_ENVELOPE' | 'MALFORMED' | 'ID_MISMATCH' };

/** Reads an envelope's audience, with openAudience's own check: the tree must hash to the envelope's audience id. */
export function readEnvelopeAudience(value: unknown): EnvelopeAudience {
  if (!isEnvelopeValue(value)) return { ok: false, reason: 'NOT_AN_ENVELOPE' };
  let coalitions: string[][];
  try {
    coalitions = coalitionsOfEnvelope(value);
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (audienceIdOf(coalitions) !== value.audience) return { ok: false, reason: 'ID_MISMATCH' };
  const members = [...new Set(coalitions.flat())].sort();
  return { ok: true, audienceId: value.audience, epoch: Number(value.epoch) || 0, coalitions, members };
}

/** True when the held identities satisfy one coalition whole (for AND: every key of it). */
export function canOpenWith(coalitions: ReadonlyArray<ReadonlyArray<string>>, held: Iterable<string>): boolean {
  const have = new Set(held);
  return coalitions.some((c) => c.length > 0 && c.every((id) => have.has(id)));
}

/** True when one of the identities appears in some coalition (it takes part in opening, alone or with others). */
export function isMemberOf(coalitions: ReadonlyArray<ReadonlyArray<string>>, identities: Iterable<string>): boolean {
  const ids = new Set(identities);
  return coalitions.some((c) => c.some((id) => ids.has(id)));
}

/** "a OR (b AND c)": coalitions joined by OR, each multi-member coalition an AND (parenthesised when there are several). */
export function formatCoalitions(
  coalitions: ReadonlyArray<ReadonlyArray<string>>,
  nameOf: (identityHash: string) => string = (id) => id.slice(0, 8),
): string {
  if (!coalitions.length) return '(no one)';
  const parts = coalitions.map((c) => {
    const names = c.map(nameOf);
    if (names.length === 1) return names[0];
    const joined = names.join(' AND ');
    return coalitions.length > 1 ? '(' + joined + ')' : joined;
  });
  return parts.join(' OR ');
}
