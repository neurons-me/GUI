// The status the QR shows, as a pure function (useQRConnect draws it; tests pin it).
//
// The door's state and the shared context's re-verification are facts about THIS page's own gateway. Another host is
// answered by that host alone, so neither applies to it: its channel decides.
//
// A LOCAL door on loopback (the page and the monad it reads are both on this machine, see react/loopback.ts) is green
// from the real monad checks -- its /__surface layer is up and the root it answered is verified -- whether or not it
// also speaks NRP over a socket: a bare local monad has no /nrp, and the channel is not required there. Everywhere
// else nothing changes: a local root still needs its wss:// channel.
import type { ResolutionState } from '@/gui/All.This/NRP/Beatle/Beatle.types';
import type { CleakerRootStatus } from '@/react/session/verifiedCleakerRoot';
import type { LayerState } from '@/react/session/doorLayers';

export type ConnectionStatus = 'idle' | 'checking' | 'confirmed' | 'error' | 'off';

export function connectionStatusOf(input: {
  attempting: boolean;
  /** Another host's root (null: the page's own door). */
  remoteRoot: string | null;
  door: { off: boolean; checking: boolean; monad?: LayerState | null };
  channelState: ResolutionState;
  sharedRootStatus: CleakerRootStatus;
  /** The page AND the endpoint it reads are on loopback (computed from window.location, never from an answer). */
  loopbackDoor?: boolean;
}): ConnectionStatus {
  const { attempting, remoteRoot, door, channelState, sharedRootStatus } = input;
  if (attempting) return 'checking';
  if (!remoteRoot && door.off) return 'off';
  if (!remoteRoot && door.checking) return 'checking';
  if (!remoteRoot && input.loopbackDoor) {
    if (door.monad === 'error') return 'error';
    if (sharedRootStatus === 'confirmed' && (door.monad === 'up' || door.monad == null)) return 'confirmed';
    if (sharedRootStatus === 'error') return 'error';
    return 'checking';
  }
  if (channelState === 'error' || channelState === 'invalid') return 'error';
  if (channelState === 'parsing' || channelState === 'connecting' || channelState === 'resolving') return 'checking';
  if (channelState === 'connected' || channelState === 'streaming') {
    return remoteRoot ? 'confirmed' : sharedRootStatus === 'error' ? 'error' : sharedRootStatus === 'checking' ? 'checking' : 'confirmed';
  }
  return 'idle';
}
