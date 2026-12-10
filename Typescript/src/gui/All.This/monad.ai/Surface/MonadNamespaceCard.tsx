// MonadNamespaceCard — composes 2 pieces of a namespace surface: the
// monad.ai orb (the subtractive-synthesis identicon bubble, "is this
// physical surface healthy") and MonadMesh (which monads are live/sleeping
// under it, plus restart-all). Pure display: all data comes in via props.
//
// Used to also include MonadClaims (namespace claim/user rows) as a third
// section here — removed on purpose: claims belong to the NAMESPACE, not to
// a monad instance, and Cleaker/Users already shows them in full. Stacking
// a second, compact copy of the same data under an orb+mesh card mixed
// two unrelated concerns (identity vs. runtime/mesh health) into one
// component. This card is purely "is this physical monad host alive, and
// what's running on it" — namespace/user identity lives elsewhere.
import * as React from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import Monad from '../monad.ai';
import type { Monad0Reading } from '@/react/session/monad0';
import MonadMesh, { MonadMeshAppEntry, MonadMeshSleepingEntry, MonadMeshRestartStatus } from './MonadMesh';

export type MonadNamespaceAppEntry = MonadMeshAppEntry;
export type MonadNamespaceSleepingEntry = MonadMeshSleepingEntry;
export type MonadNamespaceRestartStatus = MonadMeshRestartStatus;

export interface MonadNamespaceCardProps {
  /** The hostname/namespace this card represents, e.g. "suis-macbook-air.local". Omit it where the page already says so. */
  namespace?: string;
  /**
   * The monad's own name (e.g. "Haiku"), not an app's. The orb's hover label says it with the status; it also seeds the
   * orb's pattern, so each monad keeps its own. Omitted: "monad.ai".
   */
  name?: string;
  /** Drives the orb glow: true = green/online, false = red/offline, null/undefined = default blue. */
  healthy?: boolean | null;
  /** Currently live/registered monads. */
  apps: MonadNamespaceAppEntry[];
  /** Known-but-not-running monads (from the catalog) that can be woken. */
  sleepingEntries?: MonadNamespaceSleepingEntry[];
  /** Per-name "waking…" state, keyed by monad name. */
  waking?: Record<string, boolean>;
  /** Called when the user clicks "wake" on a sleeping monad. */
  onWake?: (name: string) => void;
  /** Restart-all-monads control, rendered at the bottom of the mesh section. */
  restartStatus?: MonadNamespaceRestartStatus;
  restartError?: string | null;
  onRestartAll?: () => void;
  /** Size of the orb relative to its badge size (1 = the 60px orb). A page that IS the monad's view draws it large. */
  orbScale?: number;
  /** Show the mesh list expanded (default: collapsed, as in a compact card). */
  meshDefaultOpen?: boolean;
  /**
   * Whether the monad answering here is the one the signed-in session runs on (`readMonad0`). Shown as one line under
   * the orb; the evidence and what it does not establish are its title. Omit it where the page cannot say.
   */
  detection?: Monad0Reading;
}

// what the hover label says after the name: the same three states the glow shows
function statusText(healthy: boolean | null): string {
  if (healthy === true) return 'online';
  if (healthy === false) return 'offline';
  return 'checking';
}

const cardSx = {
  position: 'relative' as const,
  width: '100%',
  borderRadius: 1.5,
  border: '1px solid',
  borderColor: 'divider',
  background: 'background.paper',
  overflow: 'hidden',
};

export default function MonadNamespaceCard({
  namespace,
  name,
  healthy = null,
  apps,
  sleepingEntries = [],
  waking = {},
  onWake,
  restartStatus = 'idle',
  restartError = null,
  onRestartAll,
  orbScale = 1,
  meshDefaultOpen = false,
  detection,
}: MonadNamespaceCardProps) {
  const orbName = name || 'monad.ai';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {namespace ? (
        <Typography variant="overline" sx={{ opacity: 0.4, letterSpacing: '0.1em' }}>
          {namespace}
        </Typography>
      ) : null}

      <Box sx={cardSx}>
        {/* monad.ai orb */}
        <Box sx={{ height: 130 * orbScale, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Box sx={{ width: 120, height: 130, flexShrink: 0, transform: orbScale === 1 ? undefined : `scale(${orbScale})`, transformOrigin: 'center' }}>
            <Monad mode="contained" kind="monad" seed={orbName} label={`${orbName} · ${statusText(healthy)}`} healthy={healthy} core="flat" ring={1.25} scale={orbScale} />
          </Box>
        </Box>

        {detection ? (
          <Box
            data-gui-node-id="GUI.monad.detection"
            data-monad-kind={detection.kind}
            title={[...detection.evidence, ...detection.caveats.map((c) => `Limit: ${c}`)].join('\n')}
            sx={{ borderTop: '1px solid', borderColor: 'divider', px: 2, py: 1 }}
          >
            <Typography variant="body2" sx={{ fontWeight: 600, color: detection.kind === 'monad0' ? 'primary.main' : 'text.primary' }}>
              {detection.headline}
            </Typography>
            {detection.caveats[0] ? (
              <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
                {detection.caveats[0]}
              </Typography>
            ) : null}
          </Box>
        ) : null}

        <Box sx={{ borderTop: '1px solid', borderColor: 'divider', px: 2, py: 1.5 }}>
          <MonadMesh
            apps={apps}
            sleepingEntries={sleepingEntries}
            waking={waking}
            onWake={onWake}
            restartStatus={restartStatus}
            restartError={restartError}
            onRestartAll={onRestartAll}
            defaultOpen={meshDefaultOpen}
          />
        </Box>
      </Box>
    </Box>
  );
}

MonadNamespaceCard.displayName = 'All.This.Monad.NamespaceCard';
