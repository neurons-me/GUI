// The closed tree model of the QR shell (Address-Design.md §13): qrShellNext's transitions (signed in and bare landing),
// the climb to the QR root, the Escape rules, the tree position of an address and the User Focus Screen Area's geometry
// in all 4 corners.
import assert from 'node:assert/strict';
import { QR_SHELL_INITIAL, computeFocusArea, focusAreaPadding, focusNodeId, qrShellNext, qrShellView, qrTreePosition, FOCUS_CLEAR, type QrShellEvent, type QrShellState } from '../src/react/session/qrShell';
import { QR_TOOLS, CAPSULE_ACTION_IDS, FOOTER_ACTION_IDS, SHELL_ACTIONS, capsuleActionItems, footerActionProps, guiLevelItems, rootLevelItems } from '../src/react/session/qrCapsuleItems';

const signedIn = { entriesInRail: true, bareLanding: false };
const bare = { entriesInRail: false, bareLanding: true };
const run = (events: QrShellEvent[], ctx = signedIn, from: QrShellState = QR_SHELL_INITIAL) => events.reduce((s, e) => qrShellNext(s, e, ctx), from);

// signed in: the QR cycles collapsed <-> railview; ⤢ expands; the QR folds the expanded bars back to collapsed
assert.equal(run([{ type: 'pressQr' }]).stage, 'railview');
assert.equal(run([{ type: 'pressQr' }, { type: 'pressQr' }]).stage, 'collapsed');
assert.equal(run([{ type: 'pressQr' }, { type: 'expand' }]).stage, 'expanded');
assert.equal(run([{ type: 'pressQr' }, { type: 'expand' }, { type: 'pressQr' }]).stage, 'collapsed');
assert.equal(run([{ type: 'expand' }, { type: 'collapse' }]).stage, 'collapsed');
// GRO-42 (t179u): the expanded bar's < chevron goes back to railview (the tree stays open), never to collapsed
{
  const ex = run([{ type: 'pressQr' }, { type: 'expand' }]);
  assert.equal(ex.stage, 'expanded');
  assert.equal(qrShellNext(ex, { type: 'toRailview' }, signedIn).stage, 'railview');
  const rv = run([{ type: 'pressQr' }]);
  assert.equal(qrShellNext(rv, { type: 'toRailview' }, signedIn).stage, 'railview', 'toRailview outside expanded changes nothing');
  assert.equal(qrShellNext(ex, { type: 'collapse' }, signedIn).stage, 'collapsed', 'the footer Collapse still folds');
  assert.equal(qrShellNext(ex, { type: 'pressQr' }, signedIn).stage, 'collapsed', 'the QR press still folds the expanded bars');
}
// Settings from railview or expanded: the tree's .GUI level opens and the tree stays open (the expanded bars give way
// to the unfolded view as the railview); a collapsed QR stays collapsed
{
  const s = run([{ type: 'pressQr' }, { type: 'openSettings', node: 'position' }]);
  assert.deepEqual([s.stage, s.node], ['railview', 'position']);
  const e = run([{ type: 'expand' }, { type: 'openSettings', node: 'themes' }]);
  assert.deepEqual([e.stage, e.node], ['railview', 'themes']);
  assert.equal(run([{ type: 'openSettings', node: 'themes' }]).stage, 'collapsed');
  const v = qrShellView(s, signedIn);
  assert.equal(v.treeLevel, 'gui');
  assert.equal(v.unfolded, true);
  assert.equal(v.shellStage, 'railview');
}
// STICKY tree (Address-Design.md §13): once open, nothing but the QR's own press (or the session ending) folds it
{
  const open = run([{ type: 'pressQr' }]);
  assert.equal(open.stage, 'railview');
  for (const ev of [
    { type: 'routeChange', landing: false }, { type: 'routeChange', landing: true }, { type: 'navigate', node: null }, { type: 'navigate', node: 'themes' },
    { type: 'climb' }, { type: 'openCard' }, { type: 'closeCard' }, { type: 'openSearch' }, { type: 'closeSearch' }, { type: 'openSettings', node: 'position' },
  ] as QrShellEvent[]) assert.equal(qrShellNext(open, ev, signedIn).stage, 'railview', ev.type);
  // a walk through the tree never closes it
  const walked = run([{ type: 'pressQr' }, { type: 'openSettings', node: 'position' }, { type: 'navigate', node: 'themes' }, { type: 'navigate', node: null }, { type: 'routeChange', landing: false }, { type: 'openSearch' }, { type: 'escape' }]);
  assert.deepEqual([walked.stage, walked.node, walked.search], ['railview', null, false]);
  // expanded stays expanded through routes, search and the card
  const ex = run([{ type: 'expand' }]);
  for (const ev of [{ type: 'routeChange', landing: false }, { type: 'openSearch' }, { type: 'openCard' }, { type: 'climb' }, { type: 'navigate', node: null }] as QrShellEvent[]) assert.equal(qrShellNext(ex, ev, signedIn).stage, 'expanded', ev.type);
  // a Settings level opened from the collapsed QR is a tree: leaving it by a place leaves the tree open
  assert.equal(run([{ type: 'openSettings', node: 'themes' }, { type: 'navigate', node: null }]).stage, 'railview');
  // only the QR press, Escape at the root level, an explicit collapse or the session ending fold it
  assert.equal(run([{ type: 'pressQr' }, { type: 'pressQr' }]).stage, 'collapsed');
  assert.equal(run([{ type: 'pressQr' }, { type: 'collapse' }]).stage, 'collapsed');
  assert.equal(run([{ type: 'pressQr' }, { type: 'sessionReset' }]).stage, 'collapsed');
}
// the climb: ← / the QR / Escape out of a .GUI node lands on the QR's root level (its railview signed in)
for (const climb of [{ type: 'climb' }, { type: 'pressQr' }, { type: 'escape' }] as QrShellEvent[]) {
  const s = run([{ type: 'openSettings', node: 'themes' }, climb]);
  assert.deepEqual([s.stage, s.node], ['railview', null], climb.type);
  // ← at the root level keeps the tree open; the QR's press, or a second Escape, sums the railview into the QR
  assert.equal(qrShellNext(s, { type: 'climb' }, signedIn).stage, 'railview');
  assert.equal(qrShellNext(s, climb.type === 'escape' ? { type: 'escape' } : { type: 'pressQr' }, signedIn).stage, 'collapsed', climb.type);
}
// bare landing: the docked QR in Settings is the root (back to the centred QR.me, no railview); outside it the QR opens the card
{
  const s = run([{ type: 'openSettings', node: 'position' }, { type: 'pressQr' }], bare);
  assert.deepEqual([s.stage, s.node, s.card], ['collapsed', null, false]);
  assert.equal(run([{ type: 'pressQr' }], bare).card, true);
  assert.equal(qrShellView(s, bare).shellStage, undefined);
  assert.equal(run([{ type: 'expand' }], bare).stage, 'collapsed');
  assert.equal(qrShellView(run([{ type: 'openSettings', node: 'position' }], bare), bare).unfolded, true);
}
// Escape: inside GUI.Address's ▾ it never reaches the tree; otherwise the nearest open thing closes first
{
  const gui = run([{ type: 'openSettings', node: 'themes' }]);
  assert.equal(qrShellNext(gui, { type: 'escape', inMenu: true }, signedIn), gui);
  const card = run([{ type: 'openCard' }, { type: 'openSearch' }]);
  assert.deepEqual([qrShellNext(card, { type: 'escape' }, signedIn).search, qrShellNext(card, { type: 'escape' }, signedIn).card], [false, true]);
  assert.equal(qrShellNext(run([{ type: 'openCard' }]), { type: 'escape' }, signedIn).card, false);
  assert.equal(qrShellNext(QR_SHELL_INITIAL, { type: 'escape' }, signedIn), QR_SHELL_INITIAL);
  // the QR with the card open folds the card first
  assert.deepEqual(run([{ type: 'openCard' }, { type: 'pressQr' }]), QR_SHELL_INITIAL);
}
// ⌘K folds the railview and opens the search; a route change folds the railview; landing closes the card
assert.deepEqual(run([{ type: 'pressQr' }, { type: 'openSearch' }]), { ...QR_SHELL_INITIAL, stage: 'railview', search: true });
assert.equal(run([{ type: 'pressQr' }, { type: 'routeChange', landing: false }]).stage, 'railview');
assert.equal(run([{ type: 'openCard' }, { type: 'routeChange', landing: true }]).card, false);
assert.equal(run([{ type: 'openCard' }, { type: 'routeChange', landing: false }]).card, true);
// a place outside .GUI leaves the tree's Settings level; a .GUI place walks it
assert.equal(run([{ type: 'openSettings', node: 'themes' }, { type: 'navigate', node: null }]).node, null);
assert.equal(run([{ type: 'openSettings', node: 'position' }, { type: 'navigate', node: 'themes' }]).node, 'themes');
// leaving the signed-in shell resets its stage; nothing changing returns the same object
assert.equal(run([{ type: 'expand' }, { type: 'sessionReset' }]).stage, 'collapsed');
assert.equal(qrShellNext(QR_SHELL_INITIAL, { type: 'collapse' }, signedIn), QR_SHELL_INITIAL);

// the tree position of an address: root (the QR) -> parent -> leaf
assert.deepEqual(qrTreePosition('/'), { path: [], leaf: null, parent: null, depth: 0 });
assert.deepEqual(qrTreePosition('/wallet'), { path: ['wallet'], leaf: 'wallet', parent: null, depth: 1 });
assert.deepEqual(qrTreePosition('/.gui/themes'), { path: ['.gui', 'themes'], leaf: 'themes', parent: '/.gui', depth: 2 });
assert.equal(focusNodeId('/.me'), 'GUI.window.layout.focus.me');
assert.equal(focusNodeId('/'), 'GUI.window.layout.focus.me');
assert.equal(focusNodeId('/.gui/themes'), 'GUI.window.layout.focus.themes');

// the User Focus Screen Area: on a roomy screen the same centre x / top y in all 4 corners, never over the QR's room
const corners = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
{
  const vp = { width: 1280, height: 800 };
  const areas = corners.map((c) => computeFocusArea(c, vp));
  for (const a of areas) {
    assert.equal(a.centerX, 640);
    assert.equal(a.focusTop, FOCUS_CLEAR);
    assert.equal(a.symmetric, true);
    assert.deepEqual([a.top, a.right, a.bottom, a.left], [FOCUS_CLEAR, FOCUS_CLEAR, FOCUS_CLEAR, FOCUS_CLEAR]);
  }
  // the docked QR (48px at an 8px inset) and its railview (the capsule column, the address row) stay outside the area
  for (const c of corners) {
    const a = computeFocusArea(c, vp);
    const qr = { left: c.endsWith('left') ? 8 : vp.width - 56, top: c.startsWith('top') ? 8 : vp.height - 56 };
    const inside = qr.left + 48 > a.left && qr.left < vp.width - a.right && qr.top + 48 > a.top && qr.top < vp.height - a.bottom;
    assert.equal(inside, false, c);
  }
}
// a phone: only the QR's own side/edge is cleared (the far sides keep a thin edge), still clear of the QR
{
  const vp = { width: 390, height: 780 };
  const tl = computeFocusArea('top-left', vp);
  const tr = computeFocusArea('top-right', vp);
  assert.equal(tl.symmetric, false);
  assert.deepEqual([tl.left, tl.right], [FOCUS_CLEAR, 12]);
  assert.deepEqual([tr.left, tr.right], [12, FOCUS_CLEAR]);
  assert.equal(tl.focusTop, FOCUS_CLEAR);
  const short = computeFocusArea('bottom-left', { width: 900, height: 400 });
  assert.deepEqual([short.top, short.bottom], [12, FOCUS_CLEAR]);
}
assert.deepEqual(focusAreaPadding({ top: 76, right: 76, bottom: 76, left: 76 }).pt, 'max(76px, calc(env(safe-area-inset-top) + 76px))');

// one action table for the capsule and the expanded footer
{
  const calls: string[] = [];
  const on = { expand: () => calls.push('expand'), settings: () => calls.push('settings'), card: () => calls.push('card'), signout: () => calls.push('signout'), collapse: () => calls.push('collapse') };
  const caps = capsuleActionItems(on);
  assert.deepEqual(caps.map((i) => i.id), [...CAPSULE_ACTION_IDS]);
  assert.deepEqual(caps.map((i) => i.component), ['action', 'action'], 'the capsule\'s session actions (⚙ is a QR tool, beside 🔍)');
  const foot = footerActionProps(on);
  assert.deepEqual(foot.map((f) => f.label), FOOTER_ACTION_IDS.map((id) => SHELL_ACTIONS[id].label));
  assert.equal(foot.find((f) => f.label === '.me'), undefined, 'no .me in the footer: the QR heading the bar is the .me');
  caps[0].onSelect(); foot[foot.length - 1].onClick();
  assert.deepEqual(calls, ['expand', 'collapse']);
  const sib = [{ text: 'Keys', href: '/keychain', route: '/keychain', current: false, icon: 'key' }, { text: 'Wallet', href: '/wallet', route: '/wallet', current: true, icon: 'wallet' }];
  const went: string[] = [];
  const root = rootLevelItems({ siblings: sib, up: '/x', idOf: (s) => s.text.toLowerCase(), iconOf: (s) => String(s.icon), go: (h) => went.push(h) }, { search: () => went.push('search'), settings: () => went.push('settings') });
  assert.deepEqual(root.map((i) => i.id), ['search', 'settings', 'keys', 'wallet'], 'the QR tools first (positions 1 and 2), then the level; no back arrow (the path is the way up)');
  root[3].onSelect(); root[1].onSelect();
  assert.deepEqual(went, ['/wallet', 'settings']);
  assert.deepEqual(QR_TOOLS.map((t) => t.label), ['Search', 'Settings'], 'one accessible name per tool in every state (the shortcut is not part of it)');
  const gui = guiLevelItems({ siblings: sib, idOf: (s) => s.text, iconOf: () => 'i', go: () => {} });
  assert.deepEqual(gui.map((i) => i.component), ['settings', 'settings'], 'the .GUI level: its nodes only, no back arrow');
  let closed = 0;
  const guiOpen = guiLevelItems({ siblings: sib, idOf: (s) => s.text, iconOf: () => 'i', go: () => {}, close: () => { closed += 1; } });
  assert.deepEqual(guiOpen.map((i) => i.id).slice(0, 1), ['settings'], 'the open node (⚙) stays first on the path, as an open branch does');
  assert.equal(guiOpen[0].active, true, '⚙ is lit while Settings is open');
  assert.equal(guiOpen.length, sib.length + 1, '⚙, then its nodes');
  guiOpen[0].onSelect();
  assert.equal(closed, 1, 'pressing ⚙ folds Settings back');
}

// GRO-43 (t181u): signed in on the namespace's own page the tree opens (railview, its entries displayed); the identity's
// saved stage is restored (collapsed respected, expanded never: it opens as railview); bare and host sites unchanged
{
  assert.equal(run([{ type: 'sessionStart' }]).stage, 'railview');
  assert.equal(run([{ type: 'sessionStart', stage: null }]).stage, 'railview');
  assert.equal(run([{ type: 'sessionStart', stage: 'collapsed' }]).stage, 'collapsed');
  assert.equal(run([{ type: 'sessionStart', stage: 'expanded' }]).stage, 'railview');
  assert.equal(run([{ type: 'sessionStart' }], bare).stage, 'collapsed', 'the bare landing never auto-opens');
  const host = { entriesInRail: false, bareLanding: false };
  assert.equal(run([{ type: 'sessionStart' }], host).stage, 'collapsed', 'a host site (siteBrand) never auto-opens');
  assert.equal(run([{ type: 'sessionStart' }, { type: 'sessionReset' }]).stage, 'collapsed', 'signing out folds the tree');
  console.log('qrShell sessionStart: ok');
}
console.log('qrShell: ok');
{
  const { focusAreaSx } = await import('../src/react/session/qrShell');
  const sx = focusAreaSx('top-left') as any;
  assert.equal(sx.pl, 'max(76px, calc(env(safe-area-inset-left) + 76px))');
  assert.equal(sx.pr, 'max(12px, calc(env(safe-area-inset-right) + 12px))');
  assert.equal(sx['@media (min-width: 720px)'].pr, 'max(76px, calc(env(safe-area-inset-right) + 76px))');
  assert.equal(sx['@media (min-height: 480px)'].pb, 'max(76px, calc(env(safe-area-inset-bottom) + 76px))');
  console.log('qrShell focusAreaSx: ok');
}

// Expanded shows every menu open: Settings is its whole .GUI level, where you are marked; the footer has no .me (the QR
// heading the bar is the .me) and ends with Sign out · Collapse.
{
  const { expandedSettingsMenu, FOOTER_ACTION_IDS: foot } = await import('../src/react/session/qrCapsuleItems');
  const went: string[] = [];
  const level = [
    { route: '/.gui/position', href: '/.gui/position', text: 'Position', icon: 'picture_in_picture_alt', current: false },
    { route: '/.gui/themes', href: '/.gui/themes', text: 'Themes', icon: 'palette', current: false },
  ] as any[];
  const menu = expandedSettingsMenu({ siblings: level, idOf: (s: any) => s.route.split('/').pop(), iconOf: (s: any) => s.icon, go: (h) => went.push(h) }, '/.gui/themes');
  assert.equal(menu.label, 'Settings');
  assert.equal(menu.defaultOpen, true);
  assert.deepEqual(menu.items.map((i) => i.label), ['Position', 'Themes']);
  assert.deepEqual(menu.items.map((i) => i.active), [false, true]);
  assert.deepEqual(menu.items.map((i) => i['data-gui-node-id']), ['GUI.window.layout.bars.left.footer.settings.position', 'GUI.window.layout.bars.left.footer.settings.themes']);
  menu.items[0].onClick();
  assert.deepEqual(went, ['/.gui/position']);
  assert.deepEqual([...foot], ['signout', 'collapse']);
}
console.log('qrShell expanded menus: ok');
