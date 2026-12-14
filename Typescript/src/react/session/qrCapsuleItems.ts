// qrCapsuleItems.ts — what the QR's railview carries at each level of the tree, and the ONE action table its capsule and
// the expanded bar's footer share (Address-Design.md §13). Pure: no React; the handlers are handed in.
//
//   root level  (the QR's own):  ← (when the level has a parent) · 🔍 · the siblings of the active level
//   .GUI level  (a Settings node): ← (climbs to the QR) · the .GUI nodes (Position, Themes)
//   actions:    Expand · Settings · .me · Sign out (capsule) — Settings · .me · Sign out · Collapse (expanded footer)
import type { QrCapsuleItem } from '@/gui/All.This/Cleaker/Corner/QrCapsule';
import type { LevelSibling } from '@/gui/Layout/Position/addressLevels';

export type ShellActionId = 'expand' | 'settings' | 'card' | 'signout' | 'collapse';
export type ShellActionDecl = { id: ShellActionId; label: string; icon: string; component: 'action' | 'settings'; nodeId?: string };

/** The QR shell's actions, declared once. */
export const SHELL_ACTIONS: Record<ShellActionId, ShellActionDecl> = {
  expand: { id: 'expand', label: 'Expand', icon: 'open_in_full', component: 'action' },
  settings: { id: 'settings', label: 'Settings', icon: 'settings', component: 'settings' },
  card: { id: 'card', label: '.me', icon: 'qr_code_2', component: 'action', nodeId: 'GUI.window.layout.bars.left.footer.me' },
  signout: { id: 'signout', label: 'Sign out', icon: 'logout', component: 'action' },
  collapse: { id: 'collapse', label: 'Collapse', icon: 'close_fullscreen', component: 'action' },
};
/** Which actions each surface carries, in order. */
export const CAPSULE_ACTION_IDS: readonly ShellActionId[] = ['expand', 'settings', 'card', 'signout'];
export const FOOTER_ACTION_IDS: readonly ShellActionId[] = ['settings', 'card', 'signout', 'collapse'];

export type ShellActionHandlers = Record<ShellActionId, () => void>;

/** The capsule's actions (QrCapsule items). */
export function capsuleActionItems(on: ShellActionHandlers): QrCapsuleItem[] {
  return CAPSULE_ACTION_IDS.map((id) => {
    const a = SHELL_ACTIONS[id];
    // the capsule's ⚙ keeps its own component name ('settings'); the rest are plain actions
    return { id: a.id, label: a.label, icon: a.icon, component: a.component, onSelect: on[id] } as QrCapsuleItem;
  });
}

/** The expanded footer's actions, as LeftBar action props (the same declarations as the capsule's). */
export function footerActionProps(on: ShellActionHandlers): { label: string; icon: string; onClick: () => void; 'data-gui-node-id'?: string; 'data-gui-component'?: string }[] {
  return FOOTER_ACTION_IDS.map((id) => {
    const a = SHELL_ACTIONS[id];
    return {
      label: a.label,
      icon: a.icon,
      onClick: on[id],
      ...(id === 'card' && a.nodeId ? { 'data-gui-node-id': a.nodeId } : null),
      ...(id === 'settings' ? { 'data-gui-component': 'settings' } : null),
    };
  });
}

export type LevelItemsInput = {
  siblings: readonly LevelSibling[];
  /** where ← climbs (null: no ←) */
  up: string | null;
  idOf: (s: LevelSibling) => string;
  iconOf: (s: LevelSibling) => string;
  /** follow a place of the table */
  go: (href: string) => void;
};

/** The root level's entries (signed in): ← · 🔍 · the active level's siblings. */
export function rootLevelItems({ siblings, up, idOf, iconOf, go }: LevelItemsInput, onSearch: () => void): QrCapsuleItem[] {
  return [
    ...(up ? [{ id: 'back', label: 'Back', icon: 'arrow_back', component: 'action', bare: true, onSelect: () => go(up) } as QrCapsuleItem] : []),
    { id: 'search', label: 'Search (⌘K)', icon: 'search', component: 'search', onSelect: onSearch } as QrCapsuleItem,
    ...siblings.map((s): QrCapsuleItem => ({ id: idOf(s), label: s.text, icon: iconOf(s), component: 'link', active: s.current, href: s.href, onSelect: () => go(s.href) })),
  ];
}

/** The .GUI level's entries: ← (climbs to the QR) · its nodes. */
export function guiLevelItems({ siblings, idOf, iconOf, go }: Omit<LevelItemsInput, 'up'>, onClimb: () => void): QrCapsuleItem[] {
  return [
    { id: 'back', label: 'Back', icon: 'arrow_back', component: 'action', bare: true, onSelect: onClimb } as QrCapsuleItem,
    ...siblings.map((s): QrCapsuleItem => ({ id: idOf(s), label: s.text, icon: iconOf(s), component: 'settings', active: s.current, href: s.href, onSelect: () => go(s.href) })),
  ];
}
