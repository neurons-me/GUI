// Card-mode login status: the QR and the username's root tree
// (keys, wallet, profile, contacts), or a Sign in action when there is
// no session. Sign out is the logout icon under the gear on CleakerQrMenu,
// not a button in this card. Used on the landing and inside that panel.
import React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import QRme, { type QRmeProps } from '@/gui/All.This/me/QR/QR.me';
import IdentityIconRow from './IdentityIconRow';
import { useTheme } from '@mui/material/styles';

/** Drawn size of the card QR, in rem (125px at a 16px root). Locked so /keys cannot change it. */
export const QR_CARD_DIAMETER_REM = 7.8125;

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
   * The .me you sign in AT. Set: the button names it (its status dot and `cleaker.me`), the action is entering that
   * namespace. null: there is no namespace to sign in at, so no button (the panel asks for one). Omitted: "Sign in".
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
  const theme = useTheme();
  const dotColor = qr.status === 'checking' ? theme.palette.warning.main
    : qr.status === 'error' ? theme.palette.error.main
      : qr.status === 'confirmed' ? theme.palette.success.main
        : theme.palette.text.disabled;
  // 'off' stays grey, as on QR.me: nothing answers there (not an error)
  // centred on the QR's own axis (same anchor as the QR above, so a pushed panel keeps them aligned)
  const axis = { position: 'relative', left: '50%', transform: 'translateX(calc(-50% + var(--qr-header-shift, 0px)))', width: 'max-content' } as const;
  return (
    <Box data-me-login="" sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', gap: 0, pb: 0, flex: '1 1 auto', minHeight: 0, overflow: 'visible', '& [data-qr-anchor]': { flex: '0 0 auto' } }}>
      <Box
        data-qr-anchor=""
        sx={{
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
      ) : signInNamespace === null ? null : (
        <Box sx={{ ...axis, mt: 1.5 }}>
          <Box
            component="button"
            type="button"
            onClick={onSignIn}
            title={signInNamespace ? `Sign in at ${signInNamespace}` : undefined}
            aria-label={signInNamespace ? `Sign in at ${signInNamespace}` : 'Sign in'}
            data-gui-node-id={`${nodeId}.signin`}
            data-signin-namespace={signInNamespace || undefined}
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 0.75,
              height: 30,
              px: 1.5,
              border: '1px solid',
              borderColor: 'primary.main',
              borderRadius: 999,
              background: 'transparent',
              color: 'primary.main',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              '&:hover': { bgcolor: 'action.hover' },
              '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
            }}
          >
            {signInNamespace ? (
              <>
                <Box component="span" aria-hidden sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: dotColor, flex: 'none' }} />
                <Typography component="span" variant="body2" sx={{ fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace', fontSize: 13, fontWeight: 600, lineHeight: 1 }}>{signInNamespace}</Typography>
              </>
            ) : (
              <Typography component="span" variant="body2" sx={{ fontWeight: 600, fontSize: 13, lineHeight: 1 }}>Sign in</Typography>
            )}
          </Box>
        </Box>
      )}
    </Box>
  );
}
