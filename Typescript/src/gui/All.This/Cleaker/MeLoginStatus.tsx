// Card-mode login status: the QR and the username's root tree
// (keys, wallet, profile, contacts); with no session the QR itself is
// the Sign in action (no separate button). Sign out is the logout icon under the gear on CleakerQrMenu,
// not a button in this card. Used on the landing and inside that panel.
import React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import QRme, { type QRmeProps } from '@/gui/All.This/me/QR/QR.me';
import { CARD_QR } from '@/gui/Theme/harmony';
import IdentityIconRow from './IdentityIconRow';

/** Drawn size of the card QR, in rem (CARD_QR, 144px at a 16px root). Locked so /keys cannot change it. */
export const QR_CARD_DIAMETER_REM = CARD_QR / 16;

function cardQrDiameterPx(): number {
  if (typeof window === 'undefined') return 125;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return (Number.isFinite(rem) && rem > 0 ? rem : 16) * QR_CARD_DIAMETER_REM;
}


export type MeLoginStatusProps = {
  nodeId: string;
  authenticated: boolean;
  qr: Pick<QRmeProps, 'value' | 'username' | 'status' | 'statusLabel' | 'perimeterLabel' | 'perimeterRootLabel' | 'editableRoot' | 'editableRootValue' | 'onEditableRootChange' | 'perimeterHandleHref'> & {
    diameter?: number;
  };
  identityHash?: string | null;
  onNavigate: (to: string) => void;
  /** Kept so callers can pass the same handler they give the panel's logout icon. Not drawn here. */
  onLogout?: () => void;
  onSignIn?: () => void;
  /**
   * The .me you sign in AT. Set: pressing the QR enters that namespace ("Sign in at cleaker.me"). null: there is no
   * namespace to sign in at, so the QR is not an action (the panel asks for one). Omitted: "Sign in".
   */
  signInNamespace?: string | null;
  /** When set, replaces the default icon row under the QR (IdentityTree already includes that row). */
  tree?: React.ReactNode;
};

export default function MeLoginStatus({
  nodeId,
  authenticated,
  qr,
  identityHash,
  onNavigate,
  onSignIn,
  signInNamespace,
  tree,
}: MeLoginStatusProps) {
  // No session: the QR itself is the way in (no separate button). A link inside the QR (its perimeter handle) keeps going where it says.
  const canSignIn = !authenticated && signInNamespace !== null && Boolean(onSignIn);
  const signInLabel = signInNamespace ? `Sign in at ${signInNamespace}` : 'Sign in';
  const signInProps = canSignIn ? {
    role: 'button',
    tabIndex: 0,
    title: signInLabel,
    'aria-label': signInLabel,
    'data-gui-node-id': `${nodeId}.signin`,
    'data-signin-namespace': signInNamespace || undefined,
    onClick: (event: React.MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('a')) return;
      onSignIn?.();
    },
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSignIn?.(); }
    },
  } : {};
  return (
    <Box data-me-login="" sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0, pb: 0, flex: '1 1 auto', minHeight: 0, overflow: 'visible', '& [data-qr-anchor]': { flex: '0 0 auto' } }}>
      <Box
        data-qr-anchor=""
        {...signInProps}
        sx={{
          ...(canSignIn ? { cursor: 'pointer', borderRadius: 1.5, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 4 } } : null),
          position: 'relative',
          left: '50%',
          // --qr-header-shift keeps this axis on the resting QR centre when
          // the paper is pushed or viewport-clamped (see CleakerQrMenu).
          transform: 'translateX(calc(-50% + var(--qr-header-shift, 0px)))',
          width: 'max-content',
        }}
      >
      <QRme
        value={qr.value}
        username={qr.username}
        diameter={qr.diameter ?? cardQrDiameterPx()}
        fitDiameter
        lockSize
        hoverFlip={false}
        clickFlip={false}
        status={qr.status}
        statusLabel={qr.statusLabel}
        perimeterLabel={qr.perimeterLabel}
        perimeterRootLabel={qr.perimeterRootLabel}
        perimeterHandleHref={qr.perimeterHandleHref}
        editableRoot={qr.editableRoot}
        editableRootValue={qr.editableRootValue}
        onEditableRootChange={qr.onEditableRootChange}
        data-gui-node-id={`${nodeId}.qr`}
      />
      </Box>
      {authenticated ? (
        <>
          {tree ?? <IdentityIconRow nodeId={nodeId} onNavigate={onNavigate} />}
          <Typography hidden variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }} data-gui-node-id={`${nodeId}.identityHash`}>
            {identityHash || ''}
          </Typography>
        </>
      ) : null}
    </Box>
  );
}
