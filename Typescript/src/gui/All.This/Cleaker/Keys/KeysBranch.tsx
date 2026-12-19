// KeysBranch.tsx — the Keys branch through the generic BranchLevel (same renderer, same level menu as Wallet):
//
//   keys              its children: the service keys and your own custom key groups (icon, name, set / not set),
//                     shown grouped by their tag — a derived view, never a level of the path
//   keys.<id>         a leaf: its fields + Save open in place (ServiceKeyCard / CustomKeyCard); the siblings step back
//                     by stages chosen from the pane's room (siblingStage.ts)
//
// The level menu under the address: "+ Add" creates a child under keys — a custom key group (name + fields), sealed in
// the same vault as the service keys (serviceKeyVault saveCustomKeys) — and "⋯" holds Keys' other actions: Signing
// keys (this identity's own keys: list, unlock, revoke, new signing key) and Recover. None of them changes the path.
// Same contract as Keys.tsx: presentation only; every keychain write goes through the callbacks the view wires.
import * as React from 'react';
import { Box, Typography } from '@/gui/Atoms';
import BranchLevel, { type BranchAdapter, type LevelNode } from '@/gui/Layout/BranchPanes/BranchLevel';
import { NodeCard, StatusDot } from '@/gui/Layout/BranchPanes/BranchNode';
import { tagLabel, tagOf } from './keysPath';
import ServiceIcon from './ServiceIcons';
import CustomKeyCard, { CustomMark } from './CustomKeyCard';
import { ServiceKeyCard, SERVICE_KEYS_CHANGED_EVENT } from './ServiceKeysSection';
import { SERVICE_DEFINITIONS, isServiceId, listCustomKeyGroups, listSavedServices, type CustomKeyGroup, type ServiceDef, type ServiceId } from './serviceKeyVault';
import { AddKeyView, ConfirmRevokeView, LocalKeyDetailView, RecoverView, type PendingLocalRegistration } from './Keys';
import type { KeychainKey } from './keychainState';

interface KeysBranchProps {
  keys: KeychainKey[];
  pendingLocalRegistrations?: PendingLocalRegistration[];
  /** Where service keys are stored (the identity namespace); null hides them. */
  serviceKeysNamespace: string | null;
  path: string[];
  onPath: (path: string[]) => void;
  /** Every open walk (BranchLevel): any key opens beside the others. */
  walks?: readonly (readonly string[])[];
  onToggle?: (node: string[]) => void;
  onRequestUnlock?: (keyId: string, passphrase: string) => void;
  onSubmitAddKey?: (label: string, admin: boolean, passphrase: string) => void | Promise<void>;
  onRetryRegistration?: (publicKeyRaw: string) => void;
  onConfirmRevoke?: (keyId: string) => void;
  onRecoverKeychain?: (label: string, passphrase: string) => void;
  /** The rail is collapsed: only what was walked to. */
  leafOnly?: boolean;
}

/** What the vault holds for this namespace — saved service ids and your own key groups (names and field names only, no
 *  passphrase) — live as keys are saved or removed. */
function useKeysIndex(namespace: string | null): { saved: Set<ServiceId>; custom: CustomKeyGroup[] } {
  const read = React.useCallback(() => ({
    saved: new Set<ServiceId>(namespace ? listSavedServices(namespace) : []),
    custom: namespace ? listCustomKeyGroups(namespace) : [],
  }), [namespace]);
  const [index, setIndex] = React.useState(read);
  React.useEffect(() => {
    setIndex(read());
    const on = () => setIndex(read());
    window.addEventListener(SERVICE_KEYS_CHANGED_EVENT, on);
    window.addEventListener('storage', on);
    return () => { window.removeEventListener(SERVICE_KEYS_CHANGED_EVENT, on); window.removeEventListener('storage', on); };
  }, [read]);
  return index;
}

const defOf = (id: string | undefined): ServiceDef | null => (id ? SERVICE_DEFINITIONS.find((d) => d.id === id) ?? null : null);
const where = (k: KeychainKey) => (k.localAvailability === 'available-unlocked' ? 'On this device · unlocked' : k.localAvailability === 'available-locked' ? 'On this device · locked' : 'Not on this device');

export default function KeysBranch({
  keys, pendingLocalRegistrations = [], serviceKeysNamespace, path, onPath, walks, onToggle,
  onRequestUnlock = () => {}, onSubmitAddKey = () => {}, onRetryRegistration = () => {}, onConfirmRevoke = () => {}, onRecoverKeychain = () => {},
  leafOnly = false,
}: KeysBranchProps) {
  const { saved, custom } = useKeysIndex(serviceKeysNamespace);
  const ns = serviceKeysNamespace;

  const nodes: LevelNode[] = ns ? [
    ...SERVICE_DEFINITIONS.map((d): LevelNode => ({
      id: d.id, label: d.name, kind: 'leaf', group: tagLabel(tagOf(d)), icon: <ServiceIcon service={d.id} size="1.1rem" />,
      on: saved.has(d.id), status: saved.has(d.id) ? 'Saved' : 'Not set',
    })),
    ...custom.map((g): LevelNode => ({
      id: g.name, label: g.display?.name || g.name, kind: 'leaf', group: 'Custom', icon: <CustomMark mark={g.mark} size="1.1rem" />,
      on: true, status: g.fields.length + (g.fields.length === 1 ? ' field' : ' fields'),
    })),
  ] : [];

  const adapter: BranchAdapter = {
    branch: 'keys',
    nodeIdPrefix: 'keychain.tile',
    children: (at) => (at.length ? [] : nodes),
    leaf: (at, close) => {
      const id = at[0];
      if (!ns) return null;
      const def = isServiceId(id) ? defOf(id) : null;
      if (def) return <ServiceLeaf leaf={def} namespace={ns} saved={saved} onClose={close} />;
      const g = custom.find((c) => c.name === id);
      return g ? (
        <CustomKeyCard key={g.name} namespace={ns} group={g} tone="branch" onClose={close} onRemoved={close} />
      ) : null;
    },
    // keys accepts a secret: your own key group (name + fields), in the same vault as the service keys
    accepts: (at) => (ns && at.length === 0 ? [{
      kind: 'secret', noun: 'key group',
      form: (done, cancel, name) => (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <CustomKeyCard namespace={ns} group={null} tone="branch" initialName={name} onSaved={() => done()} onClose={cancel} />
          <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
            Its name and fields become keys.&lt;name&gt;.&lt;field&gt;. A service (Twitch, PayPal…) is already a child: open it below.
          </Typography>
        </Box>
      ),
    }] : []),
    actions: [
      { id: 'signing', label: 'Signing keys', icon: 'fingerprint', width: 380, render: () => (
        <SigningKeysPanel keys={keys} pending={pendingLocalRegistrations} onRequestUnlock={onRequestUnlock} onSubmitAddKey={onSubmitAddKey}
          onRetryRegistration={onRetryRegistration} onConfirmRevoke={onConfirmRevoke} />
      ) },
      { id: 'recover', label: 'Recover', icon: 'restore', width: 380, render: (close) => (
        <RecoverView onRecover={async (l, p) => { await onRecoverKeychain(l, p); close(); }} onCancel={close} />
      ) },
    ],
    empty: () => <Typography variant="body2" sx={{ color: 'text.secondary' }}>Sign in to keep service keys on this device.</Typography>,
  };
  return <BranchLevel adapter={adapter} path={path} onPath={onPath} walks={walks} onToggle={onToggle} leafOnly={leafOnly} />;
}

/**
 * Signing keys: this identity's own Ed25519 keys (registered on the keychain server, revocable) — not the service keys.
 * The list, one key (unlock on this device / revoke), or a new signing key.
 */
function SigningKeysPanel({ keys, pending, onRequestUnlock, onSubmitAddKey, onRetryRegistration, onConfirmRevoke }: {
  keys: KeychainKey[]; pending: PendingLocalRegistration[];
  onRequestUnlock: (keyId: string, passphrase: string) => void; onSubmitAddKey: (label: string, admin: boolean, passphrase: string) => void | Promise<void>;
  onRetryRegistration: (publicKeyRaw: string) => void; onConfirmRevoke: (keyId: string) => void;
}) {
  const [view, setView] = React.useState<{ kind: 'list' } | { kind: 'key'; keyId: string } | { kind: 'new' }>({ kind: 'list' });
  const hasAdminKey = keys.some((k) => k.authorization === 'active' && k.localAvailability === 'available-unlocked' && k.admin);
  const signing = [...keys.filter((k) => k.authorization === 'active'), ...keys.filter((k) => k.authorization !== 'active')];
  const back = () => setView({ kind: 'list' });
  const backLink = (
    <Typography component="button" type="button" variant="caption" onClick={back}
      sx={{ alignSelf: 'flex-start', border: 'none', bgcolor: 'transparent', p: 0, font: 'inherit', color: 'text.secondary', cursor: 'pointer', '&:hover': { color: 'text.primary' } }}>← Signing keys</Typography>
  );
  if (view.kind === 'new') {
    return <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>{backLink}<AddKeyView onSubmit={async (l, a, p) => { await onSubmitAddKey(l, a, p); back(); }} onBack={back} /></Box>;
  }
  if (view.kind === 'key') {
    const key = keys.find((k) => k.keyId === view.keyId) ?? null;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        {backLink}
        <LocalKeyDetailView keyItem={key} onRequestUnlock={onRequestUnlock} onBack={back} />
        {key && key.authorization === 'active' ? (
          <Box sx={{ pt: 1.25, borderTop: '1px solid', borderColor: 'divider' }}>
            <ConfirmRevokeView keyItem={key} hasAdminKey={hasAdminKey} onConfirm={async (id) => { await onConfirmRevoke(id); back(); }} onCancel={back} />
          </Box>
        ) : null}
      </Box>
    );
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {!signing.length && !pending.length ? <Typography variant="body2" sx={{ color: 'text.secondary' }}>No signing keys yet.</Typography> : null}
      {signing.map((k) => (
        <NodeCard key={k.keyId} nodeId={'keychain.key.' + k.keyId}
          icon={k.authorization !== 'active' ? 'block' : k.admin ? 'shield_person' : 'vpn_key'}
          title={k.label + (k.admin ? ' · admin' : '')} status={k.authorization !== 'active' ? 'Revoked' : where(k)} statusTone={k.localAvailability === 'available-unlocked' && k.authorization === 'active' ? 'ok' : 'muted'}
          trailing={k.authorization === 'active' ? <StatusDot on={k.localAvailability === 'available-unlocked'} title={where(k)} /> : null}
          onClick={() => setView({ kind: 'key', keyId: k.keyId })} />
      ))}
      {pending.map((p) => (
        <NodeCard key={p.publicKeyRaw} icon="sync_problem" title={p.label} status="Not registered yet · retry" statusTone="out" onClick={() => onRetryRegistration(p.publicKeyRaw)} />
      ))}
      <NodeCard icon="add" title="New signing key" status="On this device, authorized by an admin key" onClick={() => setView({ kind: 'new' })} nodeId="keychain.key.new" />
    </Box>
  );
}

/** A service key in full: its fields + Save, and its tag (where it lives, keys.<id>, is already the address). */
function ServiceLeaf({ leaf, namespace, saved, onClose }: { leaf: ServiceDef; namespace: string; saved: Set<ServiceId>; onClose: () => void }) {
  return (
    <>
      <ServiceKeyCard namespace={namespace} def={leaf} tone="branch" hideLegacy={!saved.has(leaf.id)} onClose={onClose} />
      <Box sx={{ mt: 1.25, pt: 1, borderTop: '1px solid', borderColor: 'divider', display: 'flex', gap: 0.75, flexWrap: 'wrap', alignItems: 'baseline' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }} title={'keys.' + leaf.id + '.tag'}>tag</Typography>
        <Typography variant="caption" sx={{ fontFamily: 'monospace' }}>"{tagOf(leaf)}"</Typography>
      </Box>
    </>
  );
}
