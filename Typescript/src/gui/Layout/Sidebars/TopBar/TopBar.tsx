import { useEffect, useMemo, useRef } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';
import type { TopBarProps, TopBarElement } from './TopBar.types';
import type { TopBarActionProps } from './components/TopBarAction/TopBarAction';
import type { TopBarMenuItemProps } from './components/TopBarMenu/TopBarMenu.types';
import TopBarLink from './components/TopBarLink/TopBarLink';
import TopBarMenu from './components/TopBarMenu/TopBarMenu';
import TopBarAction from './components/TopBarAction/TopBarAction';
import { AppBar, Toolbar, Typography, Box, Avatar } from '@mui/material';
import { Link as RouterLink } from 'react-router-dom';
import { useGuiTheme, useGuiMediaQuery, useInsets, useUpdateInsets } from '@/gui-internals/Hooks';
import { mergeTopBarCollections } from '@/gui/Layout/Sidebars/Collections/resolveCollections';
const sxN = (...parts: Array<SxProps<Theme> | undefined>): SxProps<Theme> => (parts.filter(Boolean) as unknown) as SxProps<Theme>;
const buildCollapsedItems = (elements: TopBarElement[]): TopBarMenuItemProps[] => {
  const items: TopBarMenuItemProps[] = [];
  elements.forEach((el) => {
    if (el.type === 'link') {
      const { label, href, icon, iconColor, external } = el.props as any;
      if (label && href) {
        items.push({ label, href, icon, iconColor, external });
      }
    } else if (el.type === 'menu') {
      const { items: sub } = el.props as any;
      if (Array.isArray(sub)) {
        // Flatten one level: include submenu items directly
        sub.forEach((si: TopBarMenuItemProps) => items.push(si));
      }
    }
    // 'action' elements are not included in collapsed menu by default
  });
  return items;
};
/**
 * ## TopBar Layout Overview
 *
 * The TopBar is divided into three main sections:
 * - **Brand (Left)** → Displays the logo and title, linking to `homeTo`.
 * - **Center Elements** → Typically used for navigation links or menus, centered horizontally.
 * - **Right Elements** → Used for actions, user menus, or secondary navigation.
 *
 * ---
 *
 * ## Responsiveness Behavior
 *
 * The TopBar adapts dynamically to screen width using MUI breakpoints:
 *
 * | Viewport        | Breakpoint Range     | Behavior                                 |
 * |-----------------|----------------------|-------------------------------------------|
 * | **Desktop**     | ≥ 900px (`md` and up) | Shows icons **and** labels (full view).   |
 * | **Tablet**      | 600–899px (`sm`–`md`) | Shows **icons only** (labels hidden).     |
 * | **Mobile**      | < 600px (`sm` down)   | Collapses into two grouped menus.         |
 *
 * - The **center section** and **right section** each collapse into a single `TopBarMenu` trigger in mobile view.
 * - The **collapsed menus** show their corresponding grouped elements as dropdown items.
 *
 * ---
 *
 * ## Collapsed Icons
 *
 * The props `collapsedIconCenter` and `collapsedIconRight` define the icons used when the TopBar collapses into mobile view:
 *
 * ```tsx
 * <TopBar
 *   collapsedIconCenter="settings"   // default
 *   collapsedIconRight="more_horiz"  // default
 * />
 * ```
 *
 * These determine which icons appear for the two grouped mobile dropdown triggers.
 * The values should correspond to names supported by the `Icon` component (e.g., Material Symbols).
 *
 * ---
 *
 * ## Notes
 *
 * - The TopBar ensures real visual centering of `elementsCenter` using absolute positioning.
 * - Padding and insets automatically adjust based on AppBar position (`fixed`, `static`, or `sticky`).
 * - `TopBarLink` and `TopBarMenu` each accept `showLabel` for tablet responsiveness (icons-only view).
 */
export default function TopBar(props: TopBarProps) {
  const {
    title = '',
    logo = '',
    elementsCenter = [],
    elementsRight = [],
    collectionsCenter = [],
    collectionsRight = [],
    homeTo,
    noBorder = false,
    elementsLeft = [],
    hideBrand = false,
    position = 'fixed',
    sx,
    appBarSx,
    toolbarSx,
    elementsLeftSx,
    brandSx,
    logoSx,
    titleSx,
    linksSx,
    id,
    className,
    collapsedIconCenter = 'settings',
    collapsedIconRight = 'more_horiz',
  } = props;
  const theme = useGuiTheme();
  // Adjusted breakpoints for later collapse:
  const isMobile = useGuiMediaQuery(theme.breakpoints.down('sm')); // <600px
  const isDesktop = useGuiMediaQuery(theme.breakpoints.up('md')); // ≥900px
  const toolbarRef = useRef<HTMLDivElement | null>(null);
  const appBarRef = useRef<HTMLDivElement | null>(null);
  const insets = useInsets();
  const updateInsets = useUpdateInsets();
  const insetLeft = Math.max(0, Number(insets?.left ?? 0));
  const insetRight = Math.max(0, Number(insets?.right ?? 0));
  const horizontalInset = insetLeft + insetRight;
  const showBrandLabel = !isMobile;
  const resolvedCenterElements = useMemo(
    () => mergeTopBarCollections<TopBarElement>(elementsCenter, collectionsCenter, 'topBarCenter'),
    [collectionsCenter, elementsCenter]
  );
  const resolvedRightElements = useMemo(
    () => mergeTopBarCollections<TopBarElement>(elementsRight, collectionsRight, 'topBarRight'),
    [collectionsRight, elementsRight]
  );
  const brandInitial = String(title ?? '').trim().charAt(0)?.toUpperCase() || '';
  const hasBrandLink = homeTo !== null;
  const resolvedHomeTo = hasBrandLink ? (homeTo ?? '/') : undefined;
  const brandVisual = logo ? (
    <Box component="img" src={logo} alt={title ? `${title} logo` : 'Brand logo'} sx={sxN({ height: 28 }, logoSx)} />
  ) : (
    <Avatar sx={sxN({ width: 28, height: 28, fontSize: '0.8125rem' }, logoSx)}>{brandInitial || '?'}</Avatar>
  );
  // Sync nav inset with real rendered height (idempotent via provider)
  useEffect(() => {
    if (typeof updateInsets !== 'function') return;
    const measure = () => {
      const target = appBarRef.current ?? toolbarRef.current;
      const h = target?.offsetHeight ?? 48;
      updateInsets({ nav: h }, 'top-bar');
    };

    // initial measure
    measure();
    // observe toolbar size changes (density, breakpoints, etc.)
    let ro: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      const target = appBarRef.current ?? toolbarRef.current;
      if (target) {
        ro = new ResizeObserver(() => measure());
        ro.observe(target);
      }
    }

    return () => {
      if (ro) ro.disconnect();
      updateInsets({ top: 0, nav: 0 }, 'top-bar');
    };
  }, [isMobile, updateInsets]);
  // Sync insets.left with global CSS variable for layout
  useEffect(() => {
    if (insets && typeof insets.left === 'number') {
      document.documentElement.style.setProperty('--gui-inset-left', `${insets.left}px`);
    }
  }, [insets.left]);
  // Determine if the TopBar is fixed or sticky for styling
  const isFixed = position === 'fixed' || position === 'sticky';
  // Indentation handled by Toolbar padding-left via --gui-inset-left CSS variable
  const baseAppBarSx = {
    minHeight: 48,
    backgroundColor: theme.palette.background.nav,
    ...(noBorder ? {} : { borderBottom: '1px solid', borderColor: theme.palette.divider }),
    // Keep AppBar *below* the Drawer so the Drawer edge sits flush over it.
    zIndex: (theme as any)?.zIndex?.appBar ?? 1100,
    ...(isFixed && {
      top: 0,
      left: `${insetLeft}px`,
      right: `${insetRight}px`,
      width: `calc(100% - ${horizontalInset}px)`,
      transition: 'left 0.3s ease, right 0.3s ease, width 0.3s ease',
    }),
    boxSizing: 'border-box',
  } as const;
  const flowAppBarSx = !isFixed
    ? ({
        ml: `${insetLeft}px`,
        mr: `${insetRight}px`,
        width: `calc(100% - ${horizontalInset}px)`,
        transition: 'margin-left 0.3s ease, margin-right 0.3s ease, width 0.3s ease',
      } as SxProps<Theme>)
    : undefined;
  return (
    <AppBar
      id={id}
      data-gui-node-id="GUI.window.layout.bars.top"
      data-gui-component="top"
      className={className}
      position={position}
      elevation={0}
      ref={appBarRef}
      sx={sxN(
        baseAppBarSx as SxProps<Theme>,
        { '--has-topbar': 1 } as any,
        flowAppBarSx,
        sx,
        appBarSx
      )}
    >
      <Toolbar
        ref={toolbarRef}
        variant="dense"
        disableGutters
        sx={sxN(
          isFixed
            ? {
                minHeight: 48,
                pl: 1.5,
                pr: 1.5,
                py: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                position: 'relative',
              }
            : {
                minHeight: 48,
                pl: 1.5,
                pr: 1.5,
                py: 0.5,
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                position: 'relative',
              },
          toolbarSx
        )}
      >
        {!hideBrand && (
          <Box
            sx={sxN(
              {
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
                textDecoration: 'none',
                ml: 0,
                pl: 1.5,
                gap: showBrandLabel ? 1.25 : 0.75,
                '&:hover': { textDecoration: 'none' },
                cursor: hasBrandLink ? 'pointer' : 'default',
              },
              brandSx
            )}
            component={
              hasBrandLink
                ? typeof resolvedHomeTo === 'string' && /^(https?:)?\/\//.test(resolvedHomeTo)
                  ? 'a'
                  : (RouterLink as any)
                : 'div'
            }
            {...(hasBrandLink && resolvedHomeTo
              ? typeof resolvedHomeTo === 'string' && /^(https?:)?\/\//.test(resolvedHomeTo)
                ? { href: resolvedHomeTo }
                : { to: resolvedHomeTo }
              : {})}
          >
            {brandVisual}
            {showBrandLabel && title && (
              <Typography variant="h6" noWrap component="div" sx={sxN({ color: theme.palette.text.secondary, fontWeight: 500 }, titleSx)}>
                {title}
              </Typography>
            )}
          </Box>
        )}
        {/* Left Elements */}
        {elementsLeft.length > 0 && (
          <Box
            sx={sxN({
              display: 'flex',
              alignItems: 'center',
              gap: 1.25,
              minWidth: 0,
              flex: '0 1 auto',
              overflow: 'hidden',
              pl: hideBrand ? 1.5 : 0,
              color: theme.palette.text.secondary,
            } as SxProps<Theme>, elementsLeftSx)}
          >
            {elementsLeft.map((item, idx) => {
              if (item.type === 'link') return <TopBarLink showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
              if (item.type === 'menu') return <TopBarMenu showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
              if (item.type === 'action') return <TopBarAction key={idx} {...item.props} />;
              return null;
            })}
          </Box>
        )}
        {/* Center Elements */}
        {!isMobile && (
          <Box sx={{ position: 'absolute', left: '50%', transform: 'translateX(-50%)', pointerEvents: 'none', color: theme.palette.text.secondary }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, pointerEvents: 'auto' }}>
              {resolvedCenterElements.map((item, idx) => {
                if (item.type === 'link') return <TopBarLink showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
                if (item.type === 'menu') return <TopBarMenu showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
                if (item.type === 'action') return <TopBarAction key={idx} {...item.props} />;
                return null;
              })}
            </Box>
          </Box>
        )}
        {/* Right Elements */}
        <Box sx={sxN({ display: 'flex', alignItems: 'center', flexShrink: 0, marginLeft: 'auto', gap: 1.25, pr: 1.5, color: theme.palette.text.secondary, transition: 'color 0.2s ease', '&:hover': { color: theme.palette.text.primary } }, linksSx)}>
          {isMobile ? (
            <>
              {/* 'action' elements were silently dropped here -- buildCollapsedItems
                  only knows how to turn 'link'/'menu' into a TopBarMenuItemProps row
                  (a plain label+href, see its own comment), so an arbitrary element
                  (Beatle, or any future action) just vanished on mobile with no
                  warning. Actions never belonged inside that link-only dropdown
                  anyway (MUI's Menu closes on any inner click and traps focus --
                  a bad host for a live input like Beatle's), so they render here
                  as their own compact triggers, next to the hamburger rather than
                  inside it. Each action is responsible for its own collapsed
                  form (Beatle's `variant="bubble"` now expands its full bar in a
                  Popper on click -- see Beatle.tsx) the same way TopBarMenu already
                  is for links. */}
              {resolvedCenterElements.filter(el => el.type === 'action').map((item, idx) => (
                <TopBarAction key={`center-action-${idx}`} {...(item as { type: 'action'; props: TopBarActionProps }).props} />
              ))}
              {resolvedCenterElements.some(el => el.type !== 'action') && (
                <TopBarMenu label="" icon={collapsedIconCenter} items={buildCollapsedItems(resolvedCenterElements)} showLabel={false} />
              )}
              {resolvedRightElements.filter(el => el.type === 'action').map((item, idx) => (
                <TopBarAction key={`right-action-${idx}`} {...(item as { type: 'action'; props: TopBarActionProps }).props} />
              ))}
              {resolvedRightElements.some(el => el.type !== 'action') && (
                <TopBarMenu label="" icon={collapsedIconRight} items={buildCollapsedItems(resolvedRightElements)} showLabel={false} />
              )}
            </>
          ) : (
            resolvedRightElements?.map((item, idx) => {
              if (item.type === 'link') return <TopBarLink showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
              if (item.type === 'menu') return <TopBarMenu showLabel={isDesktop} key={item.props.label ?? idx} {...item.props} />;
              if (item.type === 'action') return <TopBarAction key={idx} {...item.props} />;
              return null;
            })
          )}
        </Box>
      </Toolbar>
    </AppBar>
  );
}
