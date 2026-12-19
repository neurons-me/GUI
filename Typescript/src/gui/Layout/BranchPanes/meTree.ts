// meTree.ts — the identity tree read from .me and written to it (Declarative-Branches.md §8). Pure: no React, no
// session. A branch is a .me path (`profile`, `contacts`); its children are what the kernel returns under it; a write is
// `me.<path>(value)`, shown to the person before it is sent (the form says what it will write).

/** A value read back from .me: a branch (an object of children) or a leaf (anything else). */
export type MeValue = unknown;

export interface MeChild {
  /** The child's own segment (`email`, `ana`). */
  id: string;
  value: MeValue;
  /** Has children of its own (an object), or is a value (a leaf). */
  branch: boolean;
}

const isObject = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

/** The children the kernel returned under a path, in a stable order (by segment). A leaf or nothing: no children. */
export function meChildren(value: MeValue): MeChild[] {
  if (!isObject(value)) return [];
  return Object.keys(value).sort((a, b) => a.localeCompare(b)).map((id) => ({ id, value: value[id], branch: isObject(value[id]) }));
}

/** The value at `at` under a branch's value (`at` relative to the branch root). */
export function meAt(value: MeValue, at: readonly string[]): MeValue {
  let v: unknown = value;
  for (const seg of at) {
    if (!isObject(v)) return undefined;
    v = v[seg];
  }
  return v;
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** A path as .me code: `me.profile.email`, with a segment that is not an identifier in brackets (`me.contacts["ana-l"]`). */
export function meCode(path: readonly string[]): string {
  return 'me' + path.map((s) => (IDENT.test(s) ? '.' + s : '[' + JSON.stringify(s) + ']')).join('');
}

/** The write as the person will read it before saving: `me.profile.email("ana@example.com")`. */
export function meWriteCode(path: readonly string[], value: unknown): string {
  return meCode(path) + '(' + JSON.stringify(value) + ')';
}

/** The dotted expression a session write takes (`profile.email`). */
export function meExpression(path: readonly string[]): string {
  return path.join('.');
}

/**
 * A new child's segment from a typed name: lowercase letters, digits and `_` (`Ana López` -> `ana_lopez`), never
 * starting with a digit, never taken. Accents are folded so the segment reads as the name.
 */
export function meSegment(label: string, taken: readonly string[] = []): string {
  const folded = String(label ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  let base = folded.replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'item';
  if (/^[0-9]/.test(base)) base = '_' + base;
  if (!taken.includes(base)) return base;
  let i = 2;
  while (taken.includes(base + '_' + i)) i += 1;
  return base + '_' + i;
}

/** A field of a fixed schema (Profile): its segment, its label, and why a value is refused (null: accepted). */
export interface MeFieldSpec {
  id: string;
  label: string;
  icon: string;
  validate?: (value: string) => string | null;
}

/** Profile's schema as it already is (createSeedSession.ts: profile.name / profile.email / profile.phone, scalar leaves). */
export const PROFILE_FIELDS: readonly MeFieldSpec[] = [
  { id: 'name', label: 'Name', icon: 'badge' },
  { id: 'email', label: 'Email', icon: 'mail', validate: (v) => (!v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : 'Not an email address') },
  { id: 'phone', label: 'Phone', icon: 'call', validate: (v) => (!v || /^\+?[0-9 ()-]{6,20}$/.test(v) ? null : 'Digits, spaces, ( ) - and an optional leading +') },
];

/** A contact's handle: a namespace (`ana.cleaker.me`), at least two labels. */
export function contactHandleError(handle: string): string | null {
  const h = handle.trim().toLowerCase();
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? null : 'A namespace, like ana.cleaker.me';
}

/** Who can read a branch, said in words (the visibility is declared with the branch, never inferred from the data). */
export type MeVisibility = 'public';
export function visibilityLine(visibility: MeVisibility, namespace: string, path: string): string {
  if (visibility === 'public') return `Public: anyone who reads ${namespace || 'this namespace'} can read ${path}.`;
  return '';
}
