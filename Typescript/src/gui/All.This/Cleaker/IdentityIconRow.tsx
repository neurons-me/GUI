// IdentityIconRow.tsx — personal entries under the signed-in QR card:
// keys, wallet, profile, contacts. This card is the username's root tree
// in card mode: it does not show sidebar/.GUI icons, and service icons
// (PayPal, Meta, Grok, …) belong on the keys screen, not here.
//
// By default every entry navigates (QRConnect, MeLoginStatus). Opt-in
// `unfold` lets some entries open in place instead (IdentityTree: 'keys'
// unfolds the keys tree below the row).
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Icon from '@/gui/Atoms/Icon/Icon';
import NodeTip from './NodeTip';
import { useDockRow } from './useDockRow';
import { normalizeRoute, useHoverRoute } from '@/gui-internals/Contexts/LeftSidebarContext';
import { NODE_ICON, NODE_SIZE, nodePx } from './treeMetrics';

export const PERSONAL_ENTRIES = [
  { id: 'keys', label: 'Keys', to: '/keychain', icon: 'key' },
  { id: 'wallet', label: 'Wallet', to: '/wallet', icon: 'account_balance_wallet' },
  { id: 'profile', label: 'Profile', to: '/profile', icon: 'person' },
  { id: 'contacts', label: 'Contacts', to: '/contacts', icon: 'contacts' },
  // GRO-46: the trees, keys, audiences and chains of writes the reader can see (me://<ns>/chains).
  { id: 'chains', label: 'Chains', to: '/chains', icon: 'account_tree' },
] as const;

export type PersonalEntryId = (typeof PERSONAL_ENTRIES)[number]['id'];

export interface IdentityIconRowProps {
  nodeId: string;
  onNavigate: (to: string) => void;
  /** Opt-in: entries that unfold in place instead of navigating. */
  unfold?: {
    ids: readonly PersonalEntryId[];
    expandedId: PersonalEntryId | null;
    onToggle: (id: PersonalEntryId) => void;
    /** Anchor for the tree line drawn under an unfolded entry. */
    entryRef?: (id: PersonalEntryId, el: HTMLElement | null) => void;
  };
  /** When set (a live search), only these personal entries stay visible. */
  visibleIds?: readonly PersonalEntryId[] | null;
  /**
   * Signed in on the identity root (GRO-42): the entries are the root's children, drawn in the focus centre. Each keeps
   * the data-gui-node-id it had in the shell's bar (GUI.window.layout.bars.left.<id>) and shares the hover link with
   * GUI.Address's ▾ on the root.
   */
  shellNodeIds?: boolean;
  /** One strip: the entries joined edge to edge in one frame (dividers between them), not separate tiles. */
  joined?: boolean;
}

export default function IdentityIconRow({ nodeId, onNavigate: navigate, unfold, visibleIds, shellNodeIds = false, joined = false }: IdentityIconRowProps) {
  const { hoveredRoute, setHoveredRoute } = useHoverRoute();
  // Theme collection hover: Dock magnification (see useDockRow / dockMagnify.ts).
  const dock = useDockRow(nodePx());
  return (
    <Box
      ref={dock.ref}
      data-identity-actions=""
      onPointerMove={dock.onPointerMove}
      onPointerLeave={dock.onPointerLeave}
      sx={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: joined ? 0 : 1.5,
        alignItems: 'center',
        mt: joined ? 0 : '13px',
        ...(joined ? { border: '1px solid', borderColor: 'divider', borderRadius: 1.5, flexWrap: 'nowrap' } : null),
        width: 'max-content',
        maxWidth: '100%',
        boxSizing: 'border-box',
        overflow: 'visible',
        transform: 'translateX(var(--qr-header-shift, 0px))',
      }}
    >
      {PERSONAL_ENTRIES.filter((entry) => !visibleIds || visibleIds.includes(entry.id)).map((entry) => {
        const unfolds = !!unfold?.ids.includes(entry.id);
        const expanded = unfolds && unfold?.expandedId === entry.id;
        return (
          // Tooltip on the stable outer box (the Dock scales the inner button), like every tree node.
          <NodeTip key={entry.id} name={entry.label} path={`.${entry.id}`} off={expanded}>
          <Box
            data-dock-item
            ref={unfolds ? (el: HTMLElement | null) => unfold?.entryRef?.(entry.id, el) : undefined}
            sx={{ display: 'flex', position: 'relative', ...(joined ? { '&:not(:last-of-type)': { borderRight: '1px solid', borderColor: 'divider' } } : null) }}
          >
          <Box
            data-dock-avatar
            component="button"
            type="button"
            aria-label={entry.label}
            aria-expanded={unfolds ? expanded : undefined}
            onClick={() => (unfolds ? unfold!.onToggle(entry.id) : navigate(entry.to))}
            data-gui-node-id={shellNodeIds ? 'GUI.window.layout.bars.left.' + entry.id : nodeId + '.' + entry.id}
            data-child-href={entry.to}
            data-hover-synced={shellNodeIds && hoveredRoute && normalizeRoute(entry.to) === hoveredRoute ? 'true' : undefined}
            onPointerEnter={shellNodeIds ? () => setHoveredRoute(entry.to) : undefined}
            onPointerLeave={shellNodeIds ? () => setHoveredRoute(null) : undefined}
            sx={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', width: NODE_SIZE, height: NODE_SIZE, boxSizing: 'border-box', p: 0, border: '1px solid', borderColor: expanded ? 'primary.main' : 'divider', borderRadius: 1,
              background: 'transparent', color: expanded ? 'primary.main' : 'inherit', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' },
              '&[data-hover-synced="true"]': { bgcolor: 'action.hover', borderColor: 'primary.main' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 },
              ...(joined ? { border: 'none', borderRadius: 0 } : null),
            }}
          >
            <Icon name={entry.icon} fontSize={NODE_ICON} />
          </Box>
          </Box>
          </NodeTip>
        );
      })}
    </Box>
  );
}
