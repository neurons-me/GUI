// keysPath.ts — the Keys branch's pure rules: what its path may hold, what the keychain page's old links mean, and a
// key's tag (its group is a derived view, never a level: keys.twitch, not keys.social.twitch). No React.
import { isServiceId, type ServiceDef } from './serviceKeyVault';
import type { OpenBranch } from '@/gui/Layout/BranchPanes/branchPath';

/** Steps older pages used for actions or lists; actions are never places now (they open from the level menu). */
const OLD_STEPS = new Set(['add', 'signing', 'key', 'recover', 'services', 'all']);

/** '#twitch' (QRConnect's service icons) → keys.twitch; '#services', '#add', … → keys. */
export function legacyKeysFragment(segments: string[]): OpenBranch | null {
  const [s0] = segments;
  if (s0 && isServiceId(s0)) return { id: 'keys', path: [s0] };
  return s0 && OLD_STEPS.has(s0) ? { id: 'keys', path: [] } : null;
}

/** keys.<child> stays (a service or one of your own key groups); an old action step and anything past the leaf are dropped. */
export function normalizeKeysPath(path: readonly string[]): string[] {
  return path[0] && !OLD_STEPS.has(path[0]) ? [path[0]] : [];
}

const TAG_LABELS: Record<string, string> = { social: 'Social', payments: 'Payments', ai: 'AI', dev: 'Dev', messaging: 'Messaging', other: 'Other' };
export const tagOf = (def: Pick<ServiceDef, 'tag'>): string => (def.tag && def.tag.trim() ? def.tag.trim().toLowerCase() : 'other');
export const tagLabel = (tag: string): string => TAG_LABELS[tag] ?? tag.charAt(0).toUpperCase() + tag.slice(1);
