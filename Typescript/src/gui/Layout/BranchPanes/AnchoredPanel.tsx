// AnchoredPanel.tsx — a panel opened FROM its origin (a level menu control), attached to it with a small pointer instead
// of a form spread over the page. Non-modal: Escape or a click elsewhere closes it. The origin is the visible
// `[data-anchor-id]` element with its id.
import * as React from 'react';
import { alpha } from '@mui/material/styles';
import { ClickAwayListener, Paper, Popper } from '@mui/material';
import { Box, Typography } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';

export interface AnchoredPanelProps {
  /** `data-anchor-id` of the origin, or null (closed). */
  anchorId: string | null;
  title?: React.ReactNode;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}

export default function AnchoredPanel({ anchorId, title, onClose, width = 380, children }: AnchoredPanelProps) {
  const [el, setEl] = React.useState<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (!anchorId) { setEl(null); return undefined; }
    let raf = 0; let tries = 0;
    const find = () => {
      const found = Array.from(document.querySelectorAll<HTMLElement>('[data-anchor-id="' + anchorId + '"]')).find((x) => x.offsetParent !== null) ?? null;
      if (found) { setEl(found); found.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); } else if (tries++ < 30) raf = window.requestAnimationFrame(find);
    };
    find();
    return () => window.cancelAnimationFrame(raf);
  }, [anchorId]);
  React.useEffect(() => {
    if (!anchorId) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [anchorId, onClose]);
  const open = Boolean(anchorId && el && el.isConnected);
  return (
    <Popper open={open} anchorEl={el} placement="bottom-start" style={{ zIndex: 1300 }}
      modifiers={[{ name: 'offset', options: { offset: [0, 10] } }, { name: 'flip', options: { fallbackPlacements: ['top-start', 'right-start', 'left-start'] } }, { name: 'preventOverflow', options: { padding: 12 } }]}>
      <ClickAwayListener onClickAway={(e) => {
        // a click on another origin (another menu control) opens its own panel instead: leave it to that origin
        const t = e.target instanceof Element ? e.target : null;
        if (t && ((el && el.contains(t)) || t.closest('[data-anchor-id]'))) return;
        onClose();
      }}>
        <Paper data-anchored-panel={anchorId ?? ''} elevation={8}
          sx={(t) => ({ position: 'relative', width, maxWidth: 'calc(100vw - 24px)', boxSizing: 'border-box', p: 1.5, overflow: 'visible',
            border: '1px solid ' + t.palette.primary.main, borderRadius: 2, bgcolor: 'background.paper', backgroundImage: 'none',
            boxShadow: '0 12px 32px rgba(0,0,0,0.45), 0 0 0 4px ' + alpha(t.palette.primary.main, 0.12),
            '[data-popper-placement^="bottom"] &::before': { content: '""', position: 'absolute', top: -7, left: 22, width: 12, height: 12, transform: 'rotate(45deg)',
              bgcolor: 'background.paper', borderLeft: '1px solid ' + t.palette.primary.main, borderTop: '1px solid ' + t.palette.primary.main } })}>
          {title ? (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, flex: 1, minWidth: 0 }} noWrap>{title}</Typography>
              <Box component="button" type="button" aria-label="Close" title="Close (Esc)" onClick={onClose}
                sx={{ border: 'none', bgcolor: 'transparent', color: 'text.secondary', cursor: 'pointer', p: 0.25, display: 'flex', borderRadius: 1, '&:hover': { color: 'text.primary', bgcolor: 'action.hover' } }}>
                <Icon name="close" fontSize="1.05rem" />
              </Box>
            </Box>
          ) : null}
          <Box sx={{ maxHeight: '68vh', overflowY: 'auto', mx: -0.5, px: 0.5 }}>{children}</Box>
        </Paper>
      </ClickAwayListener>
    </Popper>
  );
}
