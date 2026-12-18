import React, { useState } from 'react';
import { Box, Typography, Tooltip } from '@/gui/Atoms';
import Icon from '@/gui/Atoms/Icon/Icon';
import type { LeftSidebarItemProps } from './LeftSidebarLink.types';
import { useLeftSidebar } from '@/gui-internals/Hooks';
import { normalizeRoute, useHoverRoute } from '@/gui-internals/Contexts/LeftSidebarContext';
import { alpha } from '@mui/material/styles';
import { Link as RouterLink } from 'react-router-dom';
import { LEAD_GAP, leadColSx, leadInset } from '../../leadColumn';

const SIDEBAR_RAIL_FLYOUT_Z_INDEX = 1705;

const LeftSidebarLink: React.FC<LeftSidebarItemProps & { dense?: boolean }> = ({
  label,
  icon,
  iconColor,
  href,
  to,
  active,
  off,
  onClick,
  children,
  view: viewProp,
  dense = false,
  ...rest
}) => {
  const { view: contextView } = useLeftSidebar();
  const view = viewProp ?? contextView;
  // cross-highlight: an Address ▾ entry is hovered/focused on the route this link leads to
  const { hoveredRoute } = useHoverRoute();
  const ownRoute = normalizeRoute(to ?? href);
  const linked = !!hoveredRoute && !!ownRoute && hoveredRoute === ownRoute;
  const [expanded, setExpanded] = useState(false);
  const hasChildren = Boolean(children);
  // An icon that is drawn art (the monad orb) rather than a glyph in a line box needs more air above and below it inside
  // the selected outline than a line icon does.
  const roomy = typeof icon === 'string' && /^orb:/i.test(icon);

  const handleClick = () => {
    if (hasChildren) setExpanded((prev) => !prev);
    if (onClick) onClick();
  };

  const content = (
    <Box
      sx={{
        display: 'flex',
        gap: view === 'rail' ? 1.123 : 0,
        justifyContent: view === 'rail' ? 'center' : 'flex-start',
        alignItems: 'center',
        width: view === 'rail' ? 'auto' : '100%',
        textAlign: view === 'rail' ? 'center' : 'left',
        // Open bar: the icon in the shared leading column (leadColumn.ts), the label after it.
        ...(view === 'rail' ? { px: 0 } : { pl: leadInset(1), pr: 1 }),
      }}
    >
      {icon && view === 'rail' && <Icon name={icon} iconColor={iconColor}/>}
      {view !== 'rail' && (
        <Box data-lead-col="" sx={leadColSx}>
          {icon ? <Icon name={icon} iconColor={iconColor}/> : null}
        </Box>
      )}
      {view !== 'rail' && <Typography variant="body2" sx={{ ml: LEAD_GAP, minWidth: 0 }}>{label}</Typography>}
      {hasChildren && (
        <Icon
          name={expanded ? 'expand_less' : 'expand_more'}
          iconColor={iconColor}
        />
      )}
    </Box>
  );

  return (
    <Box
      component={to ? (RouterLink as any) : href ? 'a' : 'div'}
      {...(to ? ({ to } as any) : {})}
      {...(!to && href ? ({ href } as any) : {})}
      {...(off ? ({ 'aria-disabled': true, 'data-gui-off': 'true' } as any) : {})}
      {...(linked ? ({ 'data-gui-linked-hover': 'true' } as any) : {})}
      {...rest}
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: view === 'rail' ? 'center' : 'flex-start',
        ...(view === 'rail' ? { p: 0.875 } : { py: dense ? 0.5 : 1.123, px: 0 }),
        ...(roomy ? { py: view === 'rail' ? 1.35 : 1.75 } : {}),
        backgroundColor: 'transparent',
        border: '1px solid',
        borderColor: active || linked ? 'primary.main' : 'transparent',
        color: active || linked ? 'primary.main' : 'text.primary',
        ...(linked ? {
          backgroundColor: (theme: any) => alpha(theme.palette.primary.main, active ? 0.18 : 0.12),
          boxShadow: (theme: any) => '0 0 0 1px ' + theme.palette.primary.main,
        } : {}),
        transition: 'background-color 150ms ease, border-color 150ms ease, color 150ms ease, box-shadow 150ms ease',
        // `off`: what this link leads to has nothing behind it right now. Dimmed, still a link: the page it
        // opens says what is missing.
        opacity: off ? 0.45 : 1,
        cursor: 'pointer',
        borderRadius: 1,
        textDecoration: 'none',
        width: '100%',
        '&:hover': {
          backgroundColor: 'action.hover',
          textDecoration: 'none',
        },
        position: 'relative',
      }}
      onClick={(e: any) => {
        if (hasChildren) {
          e.preventDefault();
        }
        handleClick();
      }}
    >
      {view === 'rail' ? (
        <Tooltip
          title={label}
          placement="right"
          arrow
          slotProps={{
            popper: {
              sx: {
                zIndex: SIDEBAR_RAIL_FLYOUT_Z_INDEX,
                '& .MuiTooltip-tooltip': {
                  backgroundColor: 'var(--gui-bg-nav) !important',
                  backgroundImage: 'none !important',
                  color: 'var(--gui-text-primary) !important',
                  border: '1px solid var(--gui-border)',
                  boxShadow: 3,
                },
                '& .MuiTooltip-arrow': {
                  color: 'var(--gui-bg-nav) !important',
                },
              },
            },
            tooltip: {
              sx: {
                fontSize: '0.8125rem',
                py: 0.5,
                px: 1,
                bgcolor: 'var(--gui-bg-nav)',
                color: 'var(--gui-text-primary)',
                border: '1px solid',
                borderColor: 'var(--gui-border)',
                backgroundImage: 'none',
              },
            },
            arrow: { sx: { color: 'var(--gui-bg-nav)' } },
          }}
        >
          {content}
        </Tooltip>
      ) : (
        content
      )}
      {hasChildren && (
        <>
          {expanded && view !== 'rail' && (
            <Box sx={{ pl: 2, pt: 0.5 }}>
              {React.Children.toArray(children).map((child) =>
                React.isValidElement(child) ? child : null
              )}
            </Box>
          )}
          {expanded && view === 'rail' && (
            <Box
              sx={{
                position: 'absolute',
                left: '100%',
                top: 0,
                backgroundColor: (theme) =>
                  theme.palette.background.nav || theme.palette.background.paper,
                backgroundImage: 'none',
                boxShadow: 3,
                borderRadius: 1,
                mt: -1,
                zIndex: SIDEBAR_RAIL_FLYOUT_Z_INDEX,
                p: 1,
                minWidth: 180,
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              {React.Children.toArray(children).map((child) =>
                React.isValidElement(child) ? child : null
              )}
            </Box>
          )}
        </>
      )}
    </Box>
  );
};

export default LeftSidebarLink;
