// "← Sign in": the way back from the forms that open from Sign in (register, use my identity, recover).
// Top-left, where a "back" is looked for (navigation bars put it there), on its own row so it never covers what is
// under it on a narrow screen; icon + word, so it reads without guessing. The arrow is inline, not a lazily loaded
// icon: it has to be there on the first paint, in every bundle.
import React from 'react';
import Box from '@/gui/Atoms/Box/Box';

export type BackToSignInProps = {
  onClick: () => void;
  disabled?: boolean;
  compact?: boolean;
  /** data-gui-node-id, e.g. "Claim.switchToSignIn" */
  nodeId: string;
};

export default function BackToSignIn({ onClick, disabled, compact, nodeId }: BackToSignInProps) {
  return (
    <Box
      component="button"
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Back to Sign in"
      data-gui-node-id={nodeId}
      sx={{
        alignSelf: 'flex-start',
        ml: -0.5,
        mb: compact ? -0.5 : -1,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        minHeight: 32,
        pl: 0.5,
        pr: 1,
        border: 0,
        borderRadius: 999,
        background: 'transparent',
        color: 'text.secondary',
        fontSize: '0.8125rem',
        fontWeight: 600,
        cursor: 'pointer',
        transition: 'color 120ms, background-color 120ms',
        '&:hover': { color: 'text.primary', bgcolor: 'action.hover' },
        '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
        '&:disabled': { opacity: 0.4, cursor: 'default' },
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M19 12H5" />
        <path d="M12 19l-7-7 7-7" />
      </svg>
      Sign in
    </Box>
  );
}
