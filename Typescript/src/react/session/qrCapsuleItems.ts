// qrCapsuleItems.ts — what the QR's railview carries at each level of the tree, and the ONE action table its capsule and
// the expanded bar's footer share (Address-Design.md §13). Pure: no React; the handlers are handed in.
//
//   the QR's tools: 🔍 · ⚙ — positions 1 and 2 next to the QR in EVERY state (the bare landing's column and the docked
//               track alike), so they never move when a session adds its own actions (QR_TOOL_IDS)
//   root level  (the QR's own):  🔍 · ⚙ · ← (when the level has a parent) · the siblings of the active level
//   .GUI level  (a Settings node): ← (climbs to the QR) · the .GUI nodes (Position, Themes)
//   actions:    Expand · .me · Sign out (capsule, after the level) — Settings · .me · Sign out · Collapse (expanded footer)
import type { QrCapsuleItem } from '@/gui/All.This/Cleaker/Corner/QrCapsule';
import type { LevelSibling } from '@/gui/Layout/Position/addressLevels';

export type ShellActionId = 'expand' | 'settings' | 'card' | 'signout' | 'collapse';
/** The QR's own tools: the same two, in this order, next to the QR in every state. */
export type QrToolId = 'search' | 'settings';
export type QrToolDecl = { id: QrToolId; label: string; icon: string; component: 'search' | 'settings'; shortcut?: string };
export const QR_TOOLS: readonly QrToolDecl[] = [
  { id: 'search', label: 'Search', icon: 'search', component: 'search', shortcut: '⌘K' },
  { id: 'settings', label: 'Settings', icon: 'settings', component: 'settings' },
];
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
// the capsule's .me (card) is gone: the QR itself is the .me (redundant beside it)
export const CAPSULE_ACTION_IDS: readonly ShellActionId[] = ['expand', 'signout'];
// the expanded footer: Settings is not one button there but its whole level, open (expandedSettingsMenu); no .me (the QR
// heading the bar is the .me)
export const FOOTER_ACTION_IDS: readonly ShellActionId[] = ['signout', 'collapse'];

export type ShellActionHandlers = Record<ShellActionId, () => void>;

/** The capsule's actions (QrCapsule items). */
export function capsuleActionItems(on: ShellActionHandlers): QrCapsuleItem[] {
  return CAPSULE_ACTION_IDS.map((id) => {
    const a = SHELL_ACTIONS[id];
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
      dense: true,
      ...(id === 'card' && a.nodeId ? { 'data-gui-node-id': a.nodeId } : null),
      ...(id === 'settings' ? { 'data-gui-component': 'settings' } : null),
    };
  });
}

/** The expanded bar shows every menu open: Settings is its .GUI level (Position, Themes…) written out under it, the
 *  same siblings the capsule's Settings level and GUI.Address's ▾ list, the one where you are marked. */
export function expandedSettingsMenu({ siblings, idOf, iconOf, go }: Omit<LevelItemsInput, 'up'>, here: string): {
  label: string; icon: string; defaultOpen: true; dense: true; 'data-gui-node-id': string; 'data-gui-component': 'settings';
  items: { label: string; icon: string; active: boolean; onClick: () => void; 'data-gui-node-id': string }[];
} {
  const a = SHELL_ACTIONS.settings;
  return {
    label: a.label,
    icon: a.icon,
    defaultOpen: true,
    dense: true,
    'data-gui-node-id': 'GUI.window.layout.bars.left.footer.settings',
    'data-gui-component': 'settings',
    items: siblings.map((s) => ({
      label: s.text,
      icon: iconOf(s),
      active: s.route === here,
      onClick: () => go(s.href),
      'data-gui-node-id': 'GUI.window.layout.bars.left.footer.settings.' + idOf(s),
    })),
  };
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

/** The QR's tools as track items (🔍 · ⚙), the same declarations the bare landing's column draws. */
export function qrToolItems(on: Record<QrToolId, () => void>): QrCapsuleItem[] {
  return QR_TOOLS.map((t) => ({ id: t.id, label: t.label, icon: t.icon, component: t.component, shortcut: t.shortcut, onSelect: on[t.id] } as QrCapsuleItem));
}

/** The root level's entries (signed in): 🔍 · ⚙ · the active level's siblings. No ← : the path above (the address, the
 *  QR) is the way up, so a back arrow in the icons only repeats it. */
export function rootLevelItems({ siblings, idOf, iconOf, go }: LevelItemsInput, tools: Record<QrToolId, () => void> | null): QrCapsuleItem[] {
  return [
    ...(tools ? qrToolItems(tools) : []),
    ...siblings.map((s): QrCapsuleItem => ({ id: idOf(s), label: s.text, icon: iconOf(s), component: 'link', active: s.current, href: s.href, onSelect: () => go(s.href) })),
  ];
}

/**
 * The .GUI level's entries: the open node itself (⚙, lit), then its nodes. ⚙ stays on the path like any open branch (Keys
 * stays lit while its branch is open): the tree is followed, not replaced. Pressing it folds Settings back (`close`), as
 * pressing an open branch closes it. No ← arrow: the path's root (the QR / `/`) climbs.
 */
export function guiLevelItems({ siblings, idOf, iconOf, go, close }: Omit<LevelItemsInput, 'up'> & { close?: () => void }): QrCapsuleItem[] {
  const settings = QR_TOOLS.find((t) => t.id === 'settings')!;
  return [
    ...(close ? [{ id: settings.id, label: settings.label, icon: settings.icon, component: settings.component, active: true, onSelect: close } as QrCapsuleItem] : []),
    ...siblings.map((s): QrCapsuleItem => ({ id: idOf(s), label: s.text, icon: iconOf(s), component: 'settings', active: s.current, href: s.href, onSelect: () => go(s.href) })),
  ];
}
