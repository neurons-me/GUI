// BranchLevel.tsx — ONE renderer for every branch and every depth (keys, wallet, …). A branch hands it an adapter
// (its children at a path, its leaf content, which kind of child it accepts, its secondary actions); BranchLevel draws:
//
//   the level menu   under the address (LevelMenu): "+ Add" — create a child under the level you are at
//                    (keys, wallet.accounts) — and a "⋯" with the branch's other actions. Both open a panel hanging
//                    from the menu; the path never changes for them, and closing returns to the same view. "+ Add" is
//                    generic in form, specific in content: the adapter declares what it accepts at each level
//                    (`accepts`: a secret, the next one, a name, an address), and the form is that child's own.
//   the children     the same nodes everywhere: cards, grouped when the nodes carry a group (a derived view). Choosing
//                    one walks the path (wallet → wallet.accounts → wallet.accounts.main) and folds the level to its
//                    path: only the chosen node(s) stay, the siblings wait behind the level's ▾ -- the Address's rule
//                    (its parts, a ▾ per level). The ▾ is a select you can type in (LevelPick): it lists the level's
//                    children, filters as you type, and offers "+ Add" for a name that is not there.
//                    A chosen branch unfolds its children under it on the accent line; a chosen leaf opens its content
//                    in place; rows (data, not places) are listed.
//   leaf-only        rail collapsed: only what the walk reached.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import { Box, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import AnchoredPanel from './AnchoredPanel';
import LevelMenu, { addAnchor, moreAnchor } from './LevelMenu';
import { branchAccent, NodeCard, NodeChip, NodeLeaf, NodeRow, NodeRows, StatusDot, nodeIcon } from './BranchNode';
import type { SiblingStage } from './siblingStage';
import { useSiblingStage } from './useSiblingStage';
import { CHILD_KIND_LABEL, addTarget, foldLevel, pickLevel, branchExpression, groupNodes, normalizeWalks, resolveWalk, toggleWalk, type ChildKind, type NodeKind } from './branchPath';

export interface LevelNode {
  id: string;
  label: string;
  icon: React.ReactNode;
  kind: NodeKind;
  status?: string;
  tone?: 'ok' | 'muted' | 'in' | 'out';
  /** A set / not-set dot (keys). */
  on?: boolean;
  /** Derived grouping (a key's tag): shown as small headings, never a level of the path. */
  group?: string;
}

/** A branch's secondary action, in the level menu's ⋯; its panel hangs from the menu like + Add's. */
export interface LevelAction {
  id: string;
  label: string;
  icon: string;
  width?: number;
  render: (close: () => void) => React.ReactNode;
}

/** One kind of child a level accepts: what it is, a noun for the menu, and its own form (`done` closes the panel; the path is not touched). */
export interface ChildSpec {
  kind: ChildKind;
  /** "key", "account", "network", "watched address" */
  noun: string;
  /** `name`: what was typed in a level's ▾ (the child to create), to start the form with. */
  form: (done: () => void, cancel: () => void, name?: string) => React.ReactNode;
}

export interface BranchAdapter {
  branch: string;
  /** data-gui-node-id prefix of a node (keychain.tile → keychain.tile.facebook). */
  nodeIdPrefix: string;
  children: (at: readonly string[]) => readonly LevelNode[];
  /** A leaf's content (keys.facebook: its fields). */
  leaf?: (at: readonly string[], close: () => void) => React.ReactNode;
  /** The kinds of child that can be created under `at` — the first is the default; none: no "+ Add" at this level. */
  accepts?: (at: readonly string[]) => readonly ChildSpec[];
  /** A notice drawn under the level menu at `at` (a testnet label, a warning). */
  banner?: (at: readonly string[]) => React.ReactNode;
  actions?: readonly LevelAction[];
  /** A level with no children yet. */
  empty?: (at: readonly string[]) => React.ReactNode;
  note?: string;
}

/** `at`/`name`: + Add opened from a level's ▾ with a typed name (that level, that name); without them, the level menu's. */
type Panel = { kind: 'add'; spec: number; at?: string[]; name?: string; from?: 'card' } | { kind: 'action'; id: string } | null;

export default function BranchLevel({ adapter, path, onPath, walks, onToggle, leafOnly = false }: {
  adapter: BranchAdapter;
  /** The walk the address shows (where + Add creates; what a collapsed rail shows). */
  path: readonly string[];
  onPath: (p: string[]) => void;
  /** Every open walk (a set: any node opens and closes on its own). Without it, only `path` is open (one walk). */
  walks?: readonly (readonly string[])[];
  /** A node clicked (open → close it and what hangs under it; closed → open it beside the rest). Without it: onPath. */
  onToggle?: (node: string[]) => void;
  leafOnly?: boolean;
}) {
  const { branch } = adapter;
  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const { walked, last } = resolveWalk(path, adapter.children);
  // only what exists is open: each walk is cut where its tree ends
  const open = normalizeWalks((walks ?? [path]).map((w) => resolveWalk(w, adapter.children).walked));
  const toggle = onToggle ?? ((node: string[]) => onPath(toggleWalk(open, node).path));
  const stage = useSiblingStage(rootRef, open.length > 0, '[data-level-open]');
  const [panel, setPanel] = React.useState<Panel>(null);
  const closePanel = React.useCallback(() => setPanel(null), []);
  const menuAt = addTarget(walked, last);
  const at = panel?.kind === 'add' && panel.at ? panel.at : menuAt;
  const specs = adapter.accepts?.(at) ?? [];
  const spec = panel?.kind === 'add' ? specs[Math.min(panel.spec, specs.length - 1)] ?? null : null;
  const action = panel?.kind === 'action' ? adapter.actions?.find((a) => a.id === panel.id) ?? null : null;

  if (leafOnly) return <LeafOnly adapter={adapter} walked={walked} last={last} onPath={onPath} />;

  const here = branchExpression({ id: branch, path: at });
  const more = (adapter.actions ?? []).map((a) => ({
    id: a.id, label: a.label, icon: a.icon, active: panel?.kind === 'action' && panel.id === a.id,
    onClick: () => setPanel((p) => (p?.kind === 'action' && p.id === a.id ? null : { kind: 'action', id: a.id })),
  }));
  const anchorId = panel?.kind === 'add' ? (panel.at ? (panel.from === 'card' ? addCardAnchor(branch, panel.at) : pickAnchor(branch, panel.at)) : addAnchor(branch)) : panel ? moreAnchor(branch) : null;
  // + Add lives IN the level it adds to: a card beside its cards, or an entry of its folded ▾ (a typed name that is not
  // there, or "Add <noun>" itself); it opens on that card / that ▾, for that level
  const addHere = (where: string[], name: string, from?: 'card') => setPanel((p) => (p?.kind === 'add' && p.from === from && p.at && p.at.join('/') === where.join('/') && from ? null : { kind: 'add', spec: 0, at: where, name, ...(from ? { from } : {}) }));

  return (
    <Box ref={rootRef} data-gui-node-id={branch + '.branch'} data-level-branch={branch} data-level-stage={walked.length ? stage : undefined}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, minWidth: 0 }}>
      <LevelMenu branch={branch} more={more} note={adapter.note} />
      {adapter.banner?.(at)}
      <Level adapter={adapter} at={[]} walks={open} onToggle={toggle} stage={stage} onAdd={addHere} />
      <AnchoredPanel anchorId={anchorId} onClose={closePanel} width={action?.width ?? 380}
        title={panel?.kind === 'add' ? 'New child of ' + here : action?.label ?? ''}>
        {panel?.kind === 'add' && spec ? (
          <Box data-child-kind={spec.kind} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {specs.length > 1 ? (
              <Box data-child-specs="" sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }}>
                {specs.map((s, i) => (
                  <Box key={s.noun} component="button" type="button" data-child-spec={s.kind} aria-pressed={s === spec} onClick={() => setPanel((p) => (p?.kind === 'add' ? { ...p, spec: i } : { kind: 'add', spec: i }))}
                    sx={(t) => ({ px: 1, py: 0.25, borderRadius: 1, font: 'inherit', fontSize: '0.72rem', cursor: 'pointer', bgcolor: s === spec ? alpha(t.palette.primary.main, 0.14) : 'transparent',
                      border: '1px solid ' + (s === spec ? t.palette.primary.main : t.palette.divider), color: s === spec ? t.palette.primary.main : t.palette.text.secondary })}>
                    {s.noun}
                  </Box>
                ))}
              </Box>
            ) : null}
            <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: '0.66rem' }}>Accepts {CHILD_KIND_LABEL[spec.kind]} — {spec.noun}</Typography>
            {spec.form(closePanel, closePanel, panel?.kind === 'add' ? panel.name : undefined)}
          </Box>
        ) : action ? action.render(closePanel) : null}
      </AnchoredPanel>
    </Box>
  );
}

/** A node as a card: its status tone, and a chevron (a branch) or its set / not-set dot. */
function LevelCard({ node: k, nodeId, selected = false, chevron = false, onClick }: { node: LevelNode; nodeId: string; selected?: boolean; chevron?: boolean; onClick: () => void }) {
  return (
    <NodeCard nodeId={nodeId} icon={k.icon} title={k.label} status={k.status} statusTone={k.tone ?? (k.on ? 'ok' : 'muted')} selected={selected} onClick={onClick}
      trailing={chevron && k.kind === 'branch' ? <Icon name={selected ? 'expand_less' : 'expand_more'} fontSize="1rem" style={{ opacity: 0.6 }} /> : k.on === undefined ? null : <StatusDot on={k.on} />} />
  );
}

const fade = { transition: 'opacity 180ms ease, filter 180ms ease', '@media (prefers-reduced-motion: reduce)': { transition: 'none' } };

const addCardAnchor = (branch: string, at: readonly string[]) => 'level-add:' + branchExpression({ id: branch, path: at });

/** "+ <noun>": the level's own Add, drawn as one more card of the level (dashed: it is not a node yet). */
function AddCard({ branch, at, nouns, compact, onAdd }: { branch: string; at: string[]; nouns: string[]; compact?: boolean; onAdd: () => void }) {
  const expr = branchExpression({ id: branch, path: at });
  return (
    <Box component="button" type="button" data-level-add={expr} data-anchor-id={addCardAnchor(branch, at)} data-gui-node-id={'GUI.level.add.' + [branch, ...at].join('.')}
      title={'Add ' + nouns.join(' or ') + ' under ' + expr} onClick={onAdd}
      sx={(t) => ({ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 0.5, minHeight: compact ? 30 : 52, px: 1, borderRadius: 2,
        border: '1px dashed ' + alpha(t.palette.text.primary, 0.22), bgcolor: 'transparent', color: t.palette.text.secondary, font: 'inherit', fontSize: '0.78rem', cursor: 'pointer',
        '&:hover': { color: branchAccent(t, 1), borderColor: branchAccent(t, 0.6) } })}>
      <Icon name="add" fontSize="1rem" /> {nouns[0]}
    </Box>
  );
}

function Level({ adapter, at, walks, onToggle, stage, onAdd }: { adapter: BranchAdapter; at: string[]; walks: string[][]; onToggle: (node: string[]) => void; stage: SiblingStage; onAdd: (at: string[], name: string, from?: 'card') => void }) {
  const depth = at.length;
  const kids = adapter.children(at);
  // the children open here: every one some walk passes through (walks reaching this level all start with `at`)
  const openIds = new Set(walks.filter((w) => w.length > depth).map((w) => w[depth]));
  const opened = kids.filter((k) => openIds.has(k.id));
  const nodeId = (k: LevelNode) => adapter.nodeIdPrefix + '.' + [...at, k.id].join('.');
  const choose = (k: LevelNode) => onToggle([...at, k.id]);
  const fold = foldLevel(kids.map((k) => k.id), openIds);
  const nouns = (adapter.accepts?.(at) ?? []).map((s) => s.noun);
  const addCard = (compact?: boolean) => (nouns.length ? <AddCard key="+add" branch={adapter.branch} at={at} nouns={nouns} compact={compact} onAdd={() => onAdd(at, '', 'card')} /> : null);

  if (!kids.length) {
    return <Box data-level-empty={branchExpression({ id: adapter.branch, path: at })} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>{adapter.empty?.(at) ?? (
      <Typography variant="body2" sx={{ color: 'text.secondary', fontSize: '0.78rem' }}>Nothing under {branchExpression({ id: adapter.branch, path: at })} yet{nouns.length ? '.' : ''}</Typography>
    )}{nouns.length ? <Box sx={{ maxWidth: 220 }}>{addCard()}</Box> : null}</Box>;
  }
  if (kids.every((k) => k.kind === 'row')) return <NodeRows nodes={kids} />;

  const openBlock = (sel: LevelNode, titled = true) => (sel.kind === 'leaf' ? (
    <NodeLeaf key={'open:' + sel.id} id={sel.id} sx={{ gridColumn: '1 / -1' }}>{adapter.leaf?.([...at, sel.id], () => onToggle([...at, sel.id])) ?? null}</NodeLeaf>
  ) : (
    // an open branch's children hang under its coloured title, indented — no line of their own: the branch's one line is
    // its trunk (the pane's edge); depth reads from the indent and the title, so the eye follows one line per branch
    <Box key={'open:' + sel.id} data-level-open={sel.id} sx={{ gridColumn: '1 / -1', position: 'relative', ml: 1.5, pt: 0.5,
      animation: 'levelIn 180ms ease-out', '@keyframes levelIn': { from: { opacity: 0, transform: 'translateY(-4px)' }, to: { opacity: 1, transform: 'none' } },
      '@media (prefers-reduced-motion: reduce)': { animation: 'none' } }}>
      {titled ? (
        <Typography variant="caption" sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 0.5, mb: 0.75, color: branchAccent(t, 1), fontWeight: 700, letterSpacing: '0.04em', textTransform: 'uppercase', fontSize: '0.66rem' })}>
          {sel.label}
        </Typography>
      ) : null}
      <Level adapter={adapter} at={[...at, sel.id]} walks={walks.filter((w) => w[depth] === sel.id)} onToggle={onToggle} stage={stage} onAdd={onAdd} />
    </Box>
  ));
  const openBranches = opened.filter((k) => k.kind === 'branch').map((k) => openBlock(k));
  const anyOpen = opened.length > 0;
  const expr = branchExpression({ id: adapter.branch, path: at });

  if (fold.folded) {
    // chosen: only the path stays -- the chosen node(s) and what they open -- the way the Address keeps only its parts.
    // The siblings wait behind this level's ▾ (the Address's own ▾: the same level, the same list).
    const others = fold.others;
    return (
      <Box data-level={depth} data-level-siblings="folded" sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Box data-level-path={expr} sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 0.5 }}>
          {opened.map((k) => (
            <NodeChip key={k.id} nodeId={nodeId(k)} selected icon={k.icon} label={k.label} on={k.on} title={'Close ' + branchExpression({ id: adapter.branch, path: [...at, k.id] })} onClick={() => choose(k)} />
          ))}
          {/* nothing else to pick here: no ▾ over an empty list, only what can be added */}
          {others > 0 ? (
            <LevelPick branch={adapter.branch} at={at} kids={kids} openIds={openIds} others={others} nodeId={nodeId}
              nouns={nouns} onToggle={choose} onAdd={(name) => onAdd(at, name)} />
          ) : nouns.length ? (
            <Box component="button" type="button" data-level-add={expr} data-anchor-id={addCardAnchor(adapter.branch, at)} title={'Add ' + nouns.join(' or ') + ' under ' + expr}
              onClick={() => onAdd(at, '', 'card')}
              sx={(t) => ({ display: 'inline-flex', alignItems: 'center', gap: 0.25, px: 0.75, py: 0.4, borderRadius: 99, border: '1px dashed ' + alpha(t.palette.text.primary, 0.22), bgcolor: 'transparent',
                color: t.palette.text.secondary, font: 'inherit', fontSize: '0.7rem', cursor: 'pointer', '&:hover': { color: branchAccent(t, 1), borderColor: branchAccent(t, 0.6) } })}>
              <Icon name="add" fontSize="0.9rem" />{nouns[0]}
            </Box>
          ) : null}
        </Box>
        {/* one chosen: the chip above is its name, no second title; several: each block keeps its own, or what opened
            under Bitcoin would read as Ethereum's */}
        {opened.map((k) => openBlock(k, opened.length > 1))}
      </Box>
    );
  }

  if (anyOpen && stage === 2) {
    // very tight: every sibling an icon (its name in the tooltip), then what is open
    return (
      <Box data-level={depth} sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        <Box data-level-siblings="icons" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
          {kids.map((k) => (
            <NodeChip key={k.id} nodeId={nodeId(k)} iconOnly={!openIds.has(k.id)} selected={openIds.has(k.id)} icon={k.icon} label={k.label} on={k.on}
              title={k.label + (k.status ? ' · ' + k.status : '')} onClick={() => choose(k)} />
          ))}
        </Box>
        {opened.map((k) => openBlock(k))}
      </Box>
    );
  }

  const compact = anyOpen && stage === 1;
  const groups = groupNodes(kids);
  return (
    <Box data-level={depth} data-level-siblings={anyOpen ? (compact ? 'rows' : 'dimmed') : undefined} sx={{ display: 'flex', flexDirection: 'column', gap: compact ? 1 : 1.25 }}>
      {groups.map((g) => (
        <Box key={g.group ?? '-'} data-level-group={g.group ?? ''}>
          {g.group ? <Typography variant="caption" sx={{ display: 'block', mb: 0.5, color: 'text.disabled', fontSize: '0.66rem' }}>{g.group}</Typography> : null}
          <Box sx={{ display: 'grid', gridTemplateColumns: compact ? 'repeat(auto-fill, minmax(min(100%, 150px), 1fr))' : 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))', gap: compact ? 0.5 : 1 }}>
            {g.nodes.map((k) => {
              const chosen = openIds.has(k.id);
              // an open leaf opens in its own place; an open branch stays lit and unfolds below the level
              if (chosen && k.kind === 'leaf') return openBlock(k);
              const dim = anyOpen && !chosen;
              return (
                <Box key={k.id} data-level-node={branchExpression({ id: adapter.branch, path: [...at, k.id] })}
                  sx={{ minWidth: 0, ...fade, opacity: dim ? 0.5 : 1, filter: dim ? 'saturate(0.6)' : 'none', '&:hover': { opacity: 1, filter: 'none' } }}>
                  {compact ? (
                    <NodeRow nodeId={nodeId(k)} node={k} selected={chosen} onClick={() => choose(k)} />
                  ) : (
                    <LevelCard node={k} nodeId={nodeId(k)} selected={chosen} chevron onClick={() => choose(k)} />
                  )}
                </Box>
              );
            })}
            {g === groups[groups.length - 1] ? addCard(compact) : null}
          </Box>
        </Box>
      ))}
      {openBranches}
    </Box>
  );
}

const pickAnchor = (branch: string, at: readonly string[]) => 'level-pick:' + branchExpression({ id: branch, path: at });

/**
 * A folded level's ▾: a select you can type in. It lists the level's children (the chosen ones checked); typing filters
 * them, a click (or Enter on the only match) opens or closes one beside the others -- the same toggle as the tree --
 * and a name that is not there is offered as "+ Add" when the level accepts children: + Add opens on this ▾ with it.
 */
function LevelPick({ branch, at, kids, openIds, others, nodeId, nouns, onToggle, onAdd }: {
  branch: string; at: string[]; kids: readonly LevelNode[]; openIds: ReadonlySet<string>; others: number; nodeId: (k: LevelNode) => string;
  /** what this level accepts (none: no Add in its ▾) */
  nouns: readonly string[]; onToggle: (k: LevelNode) => void; onAdd: (name: string) => void;
}) {
  const canAdd = nouns.length > 0;
  const expr = branchExpression({ id: branch, path: at });
  const anchor = pickAnchor(branch, at);
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState('');
  const close = React.useCallback(() => { setOpen(false); setTyped(''); }, []);
  const { matches, add } = pickLevel(kids, typed, canAdd);
  if (!others && !canAdd) return null;
  const pick = (k: LevelNode) => { close(); onToggle(k); };
  const create = (name: string) => { close(); onAdd(name); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (matches.length === 1) pick(matches[0]); else if (add && !matches.length) create(add);
  };
  return (
    <>
      <Box component="button" type="button" data-level-pick={expr} data-anchor-id={anchor} aria-expanded={open} aria-haspopup="listbox"
        aria-label={'Pick in ' + expr + (others ? ' (' + others + ' more)' : '')} title={'Pick or add in ' + expr} onClick={() => (open ? close() : setOpen(true))}
        sx={(t) => ({ display: 'inline-flex', alignItems: 'center', gap: 0.25, px: 0.6, py: 0.4, borderRadius: 99, border: '1px solid ' + (open ? branchAccent(t, 0.6) : t.palette.divider), bgcolor: 'transparent',
          color: open ? t.palette.text.primary : t.palette.text.secondary, font: 'inherit', fontSize: '0.7rem', cursor: 'pointer', '&:hover': { color: t.palette.text.primary, borderColor: branchAccent(t, 0.6) } })}>
        <Icon name={open ? 'expand_less' : 'expand_more'} fontSize="0.95rem" />{others || null}
      </Box>
      <AnchoredPanel anchorId={open ? anchor : null} onClose={close} width={260} title={expr}>
        <Box data-level-pick-list={expr} sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          <Box component="input" autoFocus value={typed} placeholder={canAdd ? 'Search or add…' : 'Search…'} aria-label={'Search in ' + expr}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTyped(e.target.value)} onKeyDown={onKey} data-level-pick-input=""
            sx={(t) => ({ width: '100%', boxSizing: 'border-box', px: 1, py: 0.6, borderRadius: 1, border: '1px solid ' + t.palette.divider, bgcolor: 'transparent',
              color: t.palette.text.primary, font: 'inherit', fontSize: '0.8rem', outline: 'none', '&:focus': { borderColor: branchAccent(t, 1) } })} />
          <Box role="listbox" aria-multiselectable aria-label={expr} sx={{ display: 'flex', flexDirection: 'column', gap: 0.25, maxHeight: 280, overflowY: 'auto' }}>
            {matches.map((k) => {
              const on = openIds.has(k.id);
              return (
                <Box key={k.id} component="button" type="button" role="option" aria-selected={on} data-gui-node-id={nodeId(k) + '.pick'} onClick={() => pick(k)}
                  title={k.label + (k.status ? ' · ' + k.status : '')}
                  sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 0.75, px: 0.75, py: 0.5, borderRadius: 1, border: 0, bgcolor: on ? branchAccent(t, 0.12) : 'transparent',
                    color: on ? branchAccent(t, 1) : t.palette.text.primary, fontWeight: on ? 700 : 400, font: 'inherit', fontSize: '0.78rem', cursor: 'pointer', textAlign: 'left',
                    '&:hover': { bgcolor: branchAccent(t, 0.08) } })}>
                  <Box component="span" sx={{ display: 'flex', flex: '0 0 auto' }}>{nodeIcon(k.icon, '0.95rem')}</Box>
                  <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k.label}</Box>
                  {on ? <Icon name="check" fontSize="0.9rem" /> : k.on === undefined ? null : <StatusDot on={k.on} />}
                </Box>
              );
            })}
            {add ? (
              <Box component="button" type="button" data-level-pick-add={add} onClick={() => create(add)}
                sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 0.75, px: 0.75, py: 0.5, borderRadius: 1, border: '1px dashed ' + t.palette.divider, bgcolor: 'transparent',
                  color: branchAccent(t, 1), font: 'inherit', fontSize: '0.78rem', cursor: 'pointer', textAlign: 'left', mt: matches.length ? 0.5 : 0 })}>
                <Icon name="add" fontSize="0.95rem" /> Add “{add}” under {expr}
              </Box>
            ) : canAdd && !typed.trim() ? (
              <Box component="button" type="button" data-level-pick-add="" onClick={() => create('')}
                sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 0.75, px: 0.75, py: 0.5, borderRadius: 1, border: '1px dashed ' + t.palette.divider, bgcolor: 'transparent',
                  color: branchAccent(t, 1), font: 'inherit', fontSize: '0.78rem', cursor: 'pointer', textAlign: 'left', mt: matches.length ? 0.5 : 0 })}>
                <Icon name="add" fontSize="0.95rem" /> {nouns[0]}
              </Box>
            ) : !matches.length ? (
              <Typography variant="caption" sx={{ color: 'text.disabled', px: 0.75 }}>Nothing called “{typed.trim()}” in {expr}.</Typography>
            ) : null}
          </Box>
        </Box>
      </AnchoredPanel>
    </>
  );
}

/** Rail collapsed: only what the walk reached — a leaf's content, or the walked branch with what it holds. */
function LeafOnly({ adapter, walked, last, onPath }: { adapter: BranchAdapter; walked: string[]; last: LevelNode | null; onPath: (p: string[]) => void }) {
  const expr = branchExpression({ id: adapter.branch, path: walked });
  if (last && last.kind === 'leaf') {
    return <Box data-gui-node-id={adapter.branch + '.branch'} data-level-leaf-only={expr}><NodeLeaf id={last.id}>{adapter.leaf?.(walked, () => onPath(walked.slice(0, -1))) ?? null}</NodeLeaf></Box>;
  }
  const kids = adapter.children(walked);
  return (
    <Box data-gui-node-id={adapter.branch + '.branch'} data-level-leaf-only={expr} sx={(t) => (last ? { p: 1.5, borderRadius: 2, border: '1px solid ' + t.palette.primary.main,
      boxShadow: '0 0 0 3px ' + alpha(t.palette.primary.main, 0.12), bgcolor: 'background.paper', display: 'flex', flexDirection: 'column', gap: 1.25 } : { display: 'flex', flexDirection: 'column', gap: 1.25 })}>
      {last ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box component="span" sx={{ display: 'flex' }}>{nodeIcon(last.icon, '1.2rem')}</Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>{last.label}</Typography>
            {last.status ? <Typography variant="caption" sx={{ color: 'text.secondary' }}>{last.status}</Typography> : null}
          </Box>
          {adapter.note ? <Typography variant="caption" sx={{ color: 'text.disabled', fontSize: '0.66rem' }}>{adapter.note}</Typography> : null}
        </Box>
      ) : null}
      {kids.length ? (kids.every((k) => k.kind === 'row') ? <NodeRows nodes={kids} /> : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 180px), 1fr))', gap: 1 }}>
          {kids.map((k) => (
            <LevelCard key={k.id} node={k} nodeId={adapter.nodeIdPrefix + '.' + [...walked, k.id].join('.')} onClick={() => onPath([...walked, k.id])} />
          ))}
        </Box>
      )) : null}
    </Box>
  );
}

/** The generic child form: a name (and an optional value / status line). Used by any branch without a richer form. */
export function NewChildForm({ valueLabel = 'Value (optional)', validate, onCreate, onCancel, initialName = '' }: {
  valueLabel?: string;
  /** The name typed in the level's ▾, to start with. */
  initialName?: string;
  /** A reason the pair can't be created (e.g. "not an address"), or null when it can. */
  validate?: (label: string, value: string) => string | null;
  onCreate: (label: string, value: string) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = React.useState(initialName);
  const [value, setValue] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const field = (t: any) => ({ width: '100%', boxSizing: 'border-box', px: 1, py: 0.75, borderRadius: 1, border: '1px solid ' + t.palette.divider, bgcolor: 'transparent',
    color: t.palette.text.primary, font: 'inherit', fontSize: '0.82rem', outline: 'none', '&:focus': { borderColor: t.palette.primary.main } });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) return;
    const why = validate?.(label.trim(), value.trim()) ?? null;
    setError(why);
    if (!why) onCreate(label.trim(), value.trim());
  };
  return (
    <Box component="form" onSubmit={submit} data-new-child-form="" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>Name</Typography>
      <Box component="input" autoFocus value={label} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setLabel(e.target.value)} data-new-child-name="" sx={field} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{valueLabel}</Typography>
      <Box component="input" value={value} onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setValue(e.target.value); setError(null); }} data-new-child-value="" sx={field} />
      {error ? <Typography variant="caption" data-new-child-error="" sx={{ color: 'error.main' }}>{error}</Typography> : null}
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 0.5 }}>
        <Box component="button" type="button" onClick={onCancel} sx={(t) => ({ ...btn(t), color: t.palette.text.secondary })}>Cancel</Box>
        <Box component="button" type="submit" disabled={!label.trim()} sx={(t) => ({ ...btn(t), borderColor: t.palette.primary.main, color: t.palette.primary.main, opacity: label.trim() ? 1 : 0.5 })}>Create</Box>
      </Box>
    </Box>
  );
}
const btn = (t: any) => ({ px: 1.5, py: 0.5, borderRadius: 1, border: '1px solid ' + t.palette.divider, bgcolor: 'transparent', font: 'inherit', fontSize: '0.78rem', cursor: 'pointer' });
