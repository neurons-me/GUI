// IdentityStanding -- the line under the bare landing's QR.me in namespace mode (identityConnect.ts NamespaceStanding):
// who is connected here (`suign.localhost @ 127.0.0.1`), what they are (`owner of this gateway`), the step in progress or
// its error in one sentence, and the next step's button when it needs its own click. Draws only what it is given.
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import Button from '@/gui/Atoms/Button/Button';
import { standingView, type NamespaceStanding } from '@/react/session/identityConnect';

export type IdentityStandingProps = {
  standing?: NamespaceStanding | null;
  /** The caller's flow is running: the action waits. */
  busy?: boolean;
  nodeId: string;
  /** The QR's own label already says who is here (the namespace @ the place): no second line saying it again. */
  hideLine?: boolean;
  /**
   * Only a next step: drawn when there is something to do (an action, a step in progress, an error), never as a label of
   * the caller's role at this door. The namespace's own home is the person, not the gateway: who administers the door is
   * the gateway's pages' business.
   */
  onlyNextStep?: boolean;
};

const IdentityStanding: React.FC<IdentityStandingProps> = ({ standing, busy = false, nodeId, hideLine = false, onlyNextStep = false }) => {
  const view = standingView(standing, busy);
  if (!view) return null;
  if (onlyNextStep && !view.action && !view.status && !view.hasChildren) return null;
  return (
    <Box
      data-gui-node-id={nodeId}
      data-gui-component="Standing"
      sx={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 0.75, mt: hideLine ? 0 : 1.5, textAlign: 'center' }}
    >
      {view.line && !hideLine && (
        <Typography variant="body2" data-gui-node-id={`${nodeId}.line`} sx={{ fontWeight: 600, fontSize: '0.875rem', wordBreak: 'break-word' }}>
          {view.line}
        </Typography>
      )}
      {view.text && (
        <Typography variant="caption" data-gui-node-id={`${nodeId}.text`} sx={{ color: 'text.secondary', fontSize: '0.8125rem' }}>
          {view.text}
        </Typography>
      )}
      {view.status && (
        <Typography
          variant="caption"
          role={view.status.kind === 'error' ? 'alert' : 'status'}
          aria-live={view.status.kind === 'error' ? 'assertive' : 'polite'}
          data-gui-node-id={`${nodeId}.${view.status.kind}`}
          sx={{ color: view.status.kind === 'error' ? 'error.main' : 'text.secondary', fontSize: '0.8125rem', lineHeight: 1.35 }}
        >
          {view.status.message}
        </Typography>
      )}
      {view.hasChildren && <Box sx={{ width: '100%' }}>{standing?.children}</Box>}
      {view.action && (
        <Button
          variant="outlined"
          size="small"
          type="button"
          disabled={view.action.disabled}
          onClick={view.action.onClick}
          data-gui-node-id={`${nodeId}.action`}
        >
          {view.action.label}
        </Button>
      )}
    </Box>
  );
};

export default IdentityStanding;
