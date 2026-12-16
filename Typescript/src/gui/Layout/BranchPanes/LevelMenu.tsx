// LevelMenu.tsx — a level's menu, the same in every branch: "+ Add" (create a child under the level you are at) and
// one "⋯" with the branch's other actions. It is drawn in the branch's slot of the menu bar right under the address
// ([data-level-menu="<id>"], left by BranchPanes) through a portal, so it keeps the page's own state; its panels hang
// from it and the path never changes for them. On narrow widths everything folds into the one ⋯.
import * as React from 'react';
import { createPortal } from 'react-dom';
import { alpha } from '@mui/material/styles';
import { Menu, MenuItem } from '@mui/material';
import { Box } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';

/** The slot the level menu bar left for `branch`. */
function findSlot(branch: string): HTMLElement | null {
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-level-menu="' + branch + '"]'));
  return all.find((el) => el.offsetParent !== null) ?? all[0] ?? null;
}

function useLevelMenuSlot(branch: string): HTMLElement | null {
  const [slot, setSlot] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    let raf = 0;
    const check = () => { raf = 0; const el = findSlot(branch); setSlot((prev) => (prev === el ? prev : el)); };
    check();
    const mo = new MutationObserver(() => { if (!raf) raf = window.requestAnimationFrame(check); });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => { mo.disconnect(); if (raf) window.cancelAnimationFrame(raf); };
  }, [branch]);
  return slot;
}

function useNarrow(below = 720): boolean {
  const q = '(max-width: ' + (below - 0.02) + 'px)';
  const [narrow, setNarrow] = React.useState(() => typeof window !== 'undefined' && window.matchMedia?.(q).matches);
  React.useEffect(() => {
    const mq = window.matchMedia?.(q);
    if (!mq) return undefined;
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [q]);
  return Boolean(narrow);
}

export interface LevelControl {
  id: string;
  label: string;
  icon: string;
  onClick: () => void;
  /** Its panel is open. */
  active?: boolean;
  title?: string;
}

/** The anchor ids the menu's panels hang from (AnchoredPanel). */
export const addAnchor = (branch: string) => branch + ':add';
export const moreAnchor = (branch: string) => branch + ':more';

export default function LevelMenu({ branch, add, more, note }: {
  branch: string;
  /** "+ Add" here; absent when nothing can be created at this level. */
  add?: LevelControl;
  /** The branch's other actions, behind ⋯. */
  more: readonly LevelControl[];
  note?: string;
}) {
  const slot = useLevelMenuSlot(branch);
  const narrow = useNarrow();
  const [menuEl, setMenuEl] = React.useState<HTMLElement | null>(null);
  const items = narrow ? [...(add ? [add] : []), ...more] : more;
  if (!slot || (!items.length && !add && !note)) return null;
  const moreActive = items.some((c) => c.active);
  // narrow: the one ⋯ is also where + Add's panel hangs from
  const moreAnchorId = narrow && add?.active ? addAnchor(branch) : moreAnchor(branch);
  return createPortal(
    <>
      {add && !narrow ? (
        <Box component="button" type="button" onClick={add.onClick} title={add.title ?? add.label} aria-label={add.title ?? add.label} aria-pressed={add.active ? true : undefined}
          data-anchor-id={addAnchor(branch)} data-gui-node-id={'GUI.levelMenu.' + branch + '.add'} sx={chipSx(Boolean(add.active))}>
          <Icon name={add.icon} fontSize="0.95rem" />
          <Box component="span" sx={{ fontSize: '0.7rem', fontFamily: 'inherit' }}>{add.label}</Box>
        </Box>
      ) : null}
      {items.length ? (
        <>
          <Box component="button" type="button" aria-label={'More: ' + branch} title={items.map((c) => c.label).join(' · ')} data-gui-node-id={'GUI.levelMenu.' + branch + '.more'}
            data-anchor-id={moreAnchorId} onClick={(e: React.MouseEvent<HTMLElement>) => setMenuEl(e.currentTarget)} sx={chipSx(moreActive)}>
            <Icon name="more_horiz" fontSize="0.95rem" />
          </Box>
          <Menu anchorEl={menuEl} open={Boolean(menuEl)} onClose={() => setMenuEl(null)} disableScrollLock disableAutoFocusItem slotProps={{ paper: { sx: { minWidth: 180 } } }}>
            {items.map((c) => (
              <MenuItem key={c.id} selected={c.active} onClick={() => { setMenuEl(null); c.onClick(); }} sx={{ gap: 1, fontSize: '0.82rem' }}>
                <Icon name={c.icon} fontSize="1rem" /> {c.label}
              </MenuItem>
            ))}
            {narrow && note ? <MenuItem disabled sx={{ fontSize: '0.72rem' }}>{note}</MenuItem> : null}
          </Menu>
        </>
      ) : null}
      {note && !narrow ? <Box component="span" sx={{ fontSize: '0.62rem', color: 'text.disabled', ml: '4px', fontFamily: 'inherit' }}>{note}</Box> : null}
    </>,
    slot,
  );
}

const chipSx = (active: boolean) => (t: any) => ({
  display: 'inline-flex', alignItems: 'center', gap: '3px', height: 20, px: '5px', ml: '3px', borderRadius: '10px', cursor: 'pointer', flexShrink: 0,
  border: '1px solid ' + (active ? t.palette.primary.main : alpha(t.palette.text.primary, 0.14)),
  bgcolor: active ? alpha(t.palette.primary.main, 0.14) : 'transparent', color: active ? t.palette.primary.main : t.palette.text.secondary,
  fontFamily: 'inherit', lineHeight: 1, transition: 'border-color 150ms, color 150ms',
  '&:hover': { color: t.palette.text.primary, borderColor: alpha(t.palette.primary.main, 0.6) },
});
