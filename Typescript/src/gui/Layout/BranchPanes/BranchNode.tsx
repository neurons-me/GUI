// BranchNode.tsx — how one node of a branch is drawn, by how much room its level has (siblingStage.ts): a card, a
// compact row, or a chip; plus the status dot and the plain list a level of data (rows) is drawn as.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import { Box, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import type { LevelNode } from './BranchLevel';

/** The colour of the branch a node is drawn in: BranchPanes sets --branch-color on each pane; primary outside a pane. */
export const branchAccent = (t: { palette: { primary: { main: string } } }, a: number) =>
  a >= 1 ? 'var(--branch-color, ' + t.palette.primary.main + ')'
    : 'color-mix(in srgb, var(--branch-color, ' + t.palette.primary.main + ') ' + Math.round(a * 100) + '%, transparent)';

/** An icon given as a Material Symbols name or as an element. */
export const nodeIcon = (icon: React.ReactNode, size: string) => (typeof icon === 'string' ? <Icon name={icon} fontSize={size} /> : icon);

export function StatusDot({ on, title }: { on: boolean; title?: string }) {
  return (
    <Box component="span" title={title ?? (on ? 'Set' : 'Not set')} aria-label={title ?? (on ? 'Set' : 'Not set')}
      sx={{ flex: '0 0 auto', width: 8, height: 8, borderRadius: '50%', boxSizing: 'border-box',
        ...(on ? { bgcolor: 'success.main', boxShadow: (t: any) => '0 0 0 3px ' + alpha(t.palette.success.main, 0.18) } : { border: '1.5px solid', borderColor: 'text.disabled' }) }} />
  );
}

/** Stage 0 — a card (icon, name, one status line): a node with room. */
export function NodeCard({ icon, title, status, statusTone = 'muted', trailing, selected = false, onClick, nodeId }: {
  icon: React.ReactNode; title: string; status?: string; statusTone?: 'muted' | 'ok' | 'in' | 'out'; trailing?: React.ReactNode;
  selected?: boolean; onClick?: () => void; nodeId?: string;
}) {
  return (
    <Box component="button" type="button" onClick={onClick} data-gui-node-id={nodeId} aria-expanded={selected}
      sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 1.25, p: 1.25, borderRadius: 1.5, border: '1px solid', minWidth: 0, boxSizing: 'border-box', width: '100%',
        borderColor: selected ? branchAccent(t, 1) : t.palette.divider, bgcolor: selected ? branchAccent(t, 0.1) : t.palette.background.paper,
        boxShadow: selected ? '0 0 0 3px ' + branchAccent(t, 0.15) : 'none', scrollMarginTop: 12,
        color: t.palette.text.primary, font: 'inherit', textAlign: 'left', cursor: 'pointer', transition: 'border-color 200ms, box-shadow 200ms',
        '&:hover': { borderColor: branchAccent(t, 0.6) } })}>
      <Box sx={{ display: 'flex', width: 28, height: 28, borderRadius: 1, alignItems: 'center', justifyContent: 'center', bgcolor: 'action.hover', flex: '0 0 auto' }}>
        {nodeIcon(icon, '1.1rem')}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.82rem' }}>{title}</Typography>
        {status ? (
          <Typography variant="caption" noWrap sx={{ display: 'block', fontSize: '0.7rem',
            color: statusTone === 'ok' || statusTone === 'in' ? 'success.main' : statusTone === 'out' ? 'text.primary' : 'text.secondary' }}>{status}</Typography>
        ) : null}
      </Box>
      {trailing}
    </Box>
  );
}

/** Stage 2 — a chip (icon only when tight, its name in the tooltip): a sibling with almost no room. */
export function NodeChip({ icon, label, on, onClick, nodeId, title, selected = false, iconOnly = false }: {
  icon: React.ReactNode; label: string; on?: boolean; onClick?: () => void; nodeId?: string; title?: string; selected?: boolean;
  /** Only the icon (and status dot): the name moves to the tooltip / aria-label. */
  iconOnly?: boolean;
}) {
  return (
    <Box component="button" type="button" onClick={onClick} data-gui-node-id={nodeId} title={title ?? label} aria-label={label} aria-expanded={selected || undefined}
      sx={(t) => ({ display: 'inline-flex', alignItems: 'center', gap: 0.6, maxWidth: '100%', minWidth: 0, px: 0.9, py: 0.4, borderRadius: 99, cursor: 'pointer',
        border: '1px solid ' + (selected ? branchAccent(t, 1) : t.palette.divider), bgcolor: selected ? branchAccent(t, 0.12) : 'transparent',
        color: selected ? branchAccent(t, 1) : t.palette.text.secondary, fontWeight: selected ? 700 : 400, font: 'inherit', fontSize: '0.72rem', opacity: selected ? 1 : 0.85,
        '&:hover': { opacity: 1, color: t.palette.text.primary, borderColor: branchAccent(t, 0.6) } })}>
      <Box component="span" sx={{ display: 'flex', flex: '0 0 auto' }}>{nodeIcon(icon, '0.9rem')}</Box>
      {iconOnly ? null : <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</Box>}
      {on === undefined ? null : <StatusDot on={on} />}
    </Box>
  );
}

/** Stage 1 — a compact row (icon, name, status dot): a sibling when room is needed. */
export function NodeRow({ node, onClick, nodeId, selected = false }: { node: LevelNode; onClick: () => void; nodeId?: string; selected?: boolean }) {
  return (
    <Box component="button" type="button" onClick={onClick} data-gui-node-id={nodeId} title={node.label + (node.status ? ' · ' + node.status : '')}
      sx={(t) => ({ display: 'flex', alignItems: 'center', gap: 0.75, width: '100%', minWidth: 0, boxSizing: 'border-box', px: 0.9, py: 0.5, borderRadius: 1,
        border: '1px solid ' + (selected ? branchAccent(t, 1) : t.palette.divider), bgcolor: selected ? branchAccent(t, 0.12) : 'transparent',
        color: selected ? branchAccent(t, 1) : t.palette.text.primary, fontWeight: selected ? 700 : 400, font: 'inherit', fontSize: '0.74rem', cursor: 'pointer', textAlign: 'left',
        '&:hover': { borderColor: branchAccent(t, 0.6) } })}>
      <Box component="span" sx={{ display: 'flex', flex: '0 0 auto', fontSize: '0.95rem' }}>{nodeIcon(node.icon, '0.95rem')}</Box>
      <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{node.label}</Box>
      {node.on === undefined ? null : <StatusDot on={node.on} />}
    </Box>
  );
}

/** Rows: data inside a level (movements, balances), a plain list — not places. */
export function NodeRows({ nodes }: { nodes: readonly LevelNode[] }) {
  return (
    <Box data-level-rows="" sx={{ display: 'flex', flexDirection: 'column', borderRadius: 1.5, border: '1px solid', borderColor: 'divider', overflow: 'hidden' }}>
      {nodes.map((k, i) => (
        <Box key={k.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.25, py: 0.9, borderTop: i ? '1px solid' : 'none', borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Box component="span" sx={{ display: 'flex', opacity: 0.7 }}>{nodeIcon(k.icon, '1rem')}</Box>
          <Typography variant="body2" noWrap sx={{ flex: 1, minWidth: 0, fontSize: '0.8rem' }}>{k.label}</Typography>
          {k.status ? <Typography variant="body2" sx={{ fontSize: '0.8rem', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: k.tone === 'in' ? 'success.main' : 'text.primary' }}>{k.status}</Typography> : null}
        </Box>
      ))}
    </Box>
  );
}

/** The chosen leaf, lit: its content (fields, a form) open in its place. */
export function NodeLeaf({ id, children, sx }: { id: string; children: React.ReactNode; sx?: Record<string, unknown> }) {
  return (
    <Box data-level-open={id} sx={(t) => ({ minWidth: 0, scrollMarginTop: 12, p: 1.5, borderRadius: 2, border: '1px solid ' + branchAccent(t, 1),
      boxShadow: '0 0 0 3px ' + branchAccent(t, 0.12), bgcolor: 'background.paper', ...sx })}>{children}</Box>
  );
}
