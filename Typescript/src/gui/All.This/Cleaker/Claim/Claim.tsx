// Claim.tsx — the explicit, deliberate counterpart to Namespace's
// "Hello, I am…" sign-in form. Claiming a namespace is a decision a person
// makes on purpose, not a side effect of a mistyped or unrecognized
// username in the sign-in box (see SeedSessionProvider.tsx's
// openExistingNamespace — the auto-claim-on-CLAIM_NOT_FOUND fallback was
// removed for exactly this reason). This form is the only place that calls
// registerWithCredentials(), which always claims.
import React, { useEffect, useMemo, useState } from 'react';
import Box from '@/gui/Atoms/Box/Box';
import Typography from '@/gui/Atoms/Typography/Typography';
import TextField from '@mui/material/TextField';
import QRme from '@/gui/All.This/me/QR/QR.me';
import { CARD_QR, CARD_QR_EXPANDED, CONTROL_HEIGHT, px } from '@/gui/Theme/harmony';
import Passphrase from '@/gui/All.This/Cleaker/Passphrase/Passphrase';
import { buildCleakerNamespaceUrl } from '@/gui/All.This/Cleaker/namespaceExpression';
import {
  deriveIdentityRootBytesFromPhrase,
  deriveIdentityRootHexFromPhrase,
  generateRecoveryPhrase,
} from '@/core/identity/recoveryPhrase';
import { saveIdentityVault } from '@/core/identity/localIdentityVault';
import { buildGuessedFullNamespace } from '@/gui/All.This/Cleaker/signedRequest';
import { useOptionalSeedSessionContext } from '@/react/session/SeedSessionProvider';

// Same bubble Namespace's sign-in form shows — kept here too (not just
// on the parent page) so Claim reads as a complete page on its own
// (its own Storybook story has no Namespace chrome around it), and so
// Namespace can skip rendering a second one when it swaps in this
// component for its "register" mode. Unlike the sign-in bubble (which
// reflects whatever's typed in the OTHER form), this one previews the
// identity actually being created here: <username-so-far>.<namespace>.
const QR_DIAMETER_DEFAULT = CARD_QR;
const QR_DIAMETER_EXPANDED = CARD_QR_EXPANDED;

export interface ClaimProps {
  /** Root namespace to register into, e.g. "local.cleaker". Omit to let
   *  the session provider resolve one (active root switch, then gateway). */
  namespace?: string;
  /** Shown as a link back to the sign-in form. Omit to hide the link (e.g.
   *  when this is the only form on the page). */
  onSwitchToSignIn?: () => void;
  /**
   * Fires once the ENTIRE flow is done — claim accepted, backup confirmed,
   * local vault written — not just when the claim itself succeeds. A host
   * page (e.g. Namespace) that also renders its own authenticated view
   * needs this distinction: `session.authenticated` flips true as soon as
   * the claim is accepted, well before backup/vault are done, and switching
   * away at that point would unmount this component mid-flow and skip both.
   */
  onRegistered?: () => void;
  /** Inside a panel: the card's measure, small fields close together (same as the sign-in card there). */
  compact?: boolean;
  /**
   * The QR's border as the sign-in card draws it (label, status): the same QR.me in both forms. Once a name is typed
   * the border names what is being created, `<name>.<namespace>`.
   */
  qrBorder?: { label?: React.ComponentProps<typeof QRme>['perimeterLabel']; status?: React.ComponentProps<typeof QRme>['status']; statusLabel?: React.ComponentProps<typeof QRme>['statusLabel'] };
  sx?: any;
}

type ClaimStep = 'form' | 'backup' | 'done';

// What a claim's error means, said plainly (the raw code, e.g. "CLAIM TIMEOUT", is for logs). A lost answer is never
// shown as a failure: the session has already asked the server, with this identity, whether the claim landed
// (core/session/claimOutcome.ts); what is left is "taken", "not confirmed" or "no answer at all".
export function claimErrorText(error: unknown): string {
  const e = error as { code?: unknown; message?: unknown } | null;
  const code = String(e?.code ?? '') || String(e?.message ?? '').replace(/^(CLAIM|OPEN)\s+/, '');
  switch (code) {
    case 'NAMESPACE_TAKEN': return 'That username is already taken.';
    case 'CLAIM_UNCONFIRMED': return 'The server is slow and we could not confirm your claim yet. It may already be yours: try "Sign in" with the same username and secret in a moment.';
    case 'TIMEOUT':
    case 'NETWORK_ERROR': return 'No answer from the server. Check your connection and try again.';
    default: return String(e?.message ?? error ?? 'Something went wrong.');
  }
}

/** While a claim is pending: true once it has taken longer than `afterMs` (a slow server, said, not left silent). */
function useSlow(pending: boolean, afterMs = 3000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) { setSlow(false); return undefined; }
    const t = setTimeout(() => setSlow(true), afterMs);
    return () => clearTimeout(t);
  }, [pending, afterMs]);
  return slow;
}

export default function Claim({ namespace, onSwitchToSignIn, onRegistered, compact, qrBorder, sx }: ClaimProps) {
  const session = useOptionalSeedSessionContext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [expanded, setExpanded] = useState(false);

  // Generated ONCE per mount, not per submit — a rejected claim (namespace
  // taken, network error) must be retryable with the SAME phrase rather
  // than silently minting a new one on every click, and a phrase must
  // never be regenerated once its claim has actually been accepted (see
  // step below: the phrase only stops being "the" phrase for this identity
  // once backup is confirmed and it's wrapped into the local vault).
  const [words, setWords] = useState<string[]>(() => generateRecoveryPhrase());
  const [step, setStep] = useState<ClaimStep>('form');
  const [backupConfirmed, setBackupConfirmed] = useState(false);
  const [derivationError, setDerivationError] = useState<Error | null>(null);
  const [vaultPending, setVaultPending] = useState(false);
  const [vaultError, setVaultError] = useState<Error | null>(null);

  const qrValue = useMemo(() => {
    if (!namespace) return '';
    try {
      return buildCleakerNamespaceUrl(namespace, username.trim() || undefined);
    } catch {
      return namespace;
    }
  }, [namespace, username]);

  const slow = useSlow(Boolean(session?.pending));
  // The session's error is shared with the other forms (a failed Sign in before switching here leaves its message
  // behind): this form shows it only once it has submitted itself.
  const [attempted, setAttempted] = useState(false);
  if (!session) return null;

  const { pending, error, registerWithCredentials, semanticNamespace } = session;

  const secretsMismatch = confirmPassword.length > 0 && password !== confirmPassword;
  const canSubmit = Boolean(username.trim()) && Boolean(password) && password === confirmPassword;

  const handleRegister = async () => {
    if (!canSubmit) return;
    setAttempted(true);
    setDerivationError(null);
    // Keys exist BEFORE the claim is requested, and the claim is bound to
    // their public half via a real signed proof (createCleakerSession's
    // identityRootHex -> prove()) — never a self-asserted identityHash.
    // Derivation failing here (should only ever happen on a genuine
    // WebCrypto failure) is reported locally: registerWithCredentials()
    // hasn't been called yet, so there's nothing for the session's own
    // error state to have caught.
    let identityRootHex: string;
    try {
      identityRootHex = await deriveIdentityRootHexFromPhrase(words);
    } catch (cause) {
      setDerivationError(cause instanceof Error ? cause : new Error(String(cause)));
      return;
    }
    // A rejected claim (NAMESPACE_TAKEN, network error, ...) throws here. The session provider has already recorded the
    // failure as session.error before throwing, and that is what renders below, so the rejection is consumed here instead
    // of leaving an unhandled promise rejection behind. Nothing has been accepted, so nothing to lose or overwrite — the
    // same `words` above are still there for a retry.
    try {
      await registerWithCredentials({ username: username.trim(), password, namespace, identityRootHex });
    } catch {
      return;
    }
    setStep('backup');
  };

  const handleConfirmBackup = async () => {
    if (!backupConfirmed || !semanticNamespace || vaultPending) return;
    setVaultPending(true);
    setVaultError(null);
    try {
      // Re-derives from the phrase rather than reusing a value stashed
      // during handleRegister — one extra (cheap) HKDF pass, in exchange
      // for never having raw root bytes sitting in state any longer than
      // this one call needs them.
      const rootBytes = await deriveIdentityRootBytesFromPhrase(words);
      // Keyed by THIS browser's own guessed full namespace (username +
      // the `namespace` prop it just claimed into) -- NOT semanticNamespace
      // (the server's post-canonicalization confirmed value, e.g.
      // "local.cleaker" when `namespace` was the guessed "localhost").
      // loginWithCleaker looks the vault up under that same guess later
      // (buildGuessedFullNamespace's own doc comment has the full story) --
      // saving under the server's answer instead was a real, live-confirmed
      // bug: a vault that silently never matched its own later lookup.
      await saveIdentityVault(buildGuessedFullNamespace(username, namespace || ''), rootBytes, password);
      setStep('done');
      // The phrase has done its job (claim proven, root wrapped into the
      // local vault) — nothing downstream needs the plaintext words in
      // memory any longer, and this component staying mounted a while
      // longer (Me no longer forces a remount here) is no
      // longer a reason for them to keep sitting in state.
      setWords([]);
      setUsername('');
      setPassword('');
      setConfirmPassword('');
      onRegistered?.();
    } catch (cause) {
      setVaultError(cause instanceof Error ? cause : new Error(String(cause)));
    } finally {
      setVaultPending(false);
    }
  };

  if (step === 'backup') {
    return (
      <Box sx={{ width: '100%', maxWidth: 420, display: 'flex', flexDirection: 'column', gap: 2, ...sx }}>
        <Box sx={{ textAlign: 'center', mb: -1 }}>
          <Typography variant="h4" data-gui-node-id="Claim.backupHeading" sx={{ fontWeight: 700, letterSpacing: '-0.03em' }}>
            Back Up Your Identity
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            Claimed <strong>{semanticNamespace}</strong>. This phrase is the only way to recover it — it is never sent anywhere.
          </Typography>
        </Box>

        <Passphrase mode="reveal" words={words} confirmed={backupConfirmed} onConfirmedChange={setBackupConfirmed} />

        {vaultError && (
          <Typography variant="body2" sx={{ color: 'error.main' }}>
            {vaultError.message}
          </Typography>
        )}

        <Box
          component="button"
          type="button"
          onClick={handleConfirmBackup}
          disabled={!backupConfirmed || vaultPending}
          data-gui-node-id="Claim.confirmBackup"
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 1,
            p: 1.25,
            border: '1px solid',
            borderColor: 'primary.main',
            borderRadius: 1,
            background: 'transparent',
            color: 'primary.main',
            cursor: !backupConfirmed || vaultPending ? 'not-allowed' : 'pointer',
            fontWeight: 600,
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {vaultPending ? '…' : 'Continue'}
          </Typography>
        </Box>
      </Box>
    );
  }

  if (step === 'done') {
    return (
      <Box sx={{ width: '100%', maxWidth: 360, textAlign: 'center', ...sx }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Registered as <strong>{semanticNamespace}</strong>.
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(e: React.FormEvent) => { e.preventDefault(); if (canSubmit && !pending) void handleRegister(); }}
      sx={{ width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: compact ? 1 : 2, ...sx }}
    >
      {onSwitchToSignIn && (
        // Back to Sign in: top-left, where a "back" is looked for (navigation bars put it there), on its own row so
        // it never covers the QR on a narrow screen; icon + word, so it reads without guessing.
        <Box
          component="button"
          type="button"
          onClick={onSwitchToSignIn}
          disabled={pending}
          aria-label="Back to Sign in"
          data-gui-node-id="Claim.switchToSignIn"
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
          {/* inline, not a lazily loaded icon: it has to be there on the first paint, in every bundle */}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5" />
            <path d="M12 19l-7-7 7-7" />
          </svg>
          Sign in
        </Box>
      )}
      <Box
        role="button"
        tabIndex={0}
        data-gui-node-id="Claim.qr"
        aria-label={expanded ? 'Shrink .me QR' : 'Expand .me QR to scan'}
        onClick={() => setExpanded((value) => !value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setExpanded((value) => !value);
          }
        }}
        sx={{ cursor: 'pointer', display: 'inline-flex', alignSelf: 'center' }}
      >
        <QRme
          value={qrValue}
          username={username.trim() || undefined}
          diameter={expanded ? QR_DIAMETER_EXPANDED : QR_DIAMETER_DEFAULT}
          fitDiameter={Boolean(compact) && !expanded}
          lockSize={Boolean(compact) && !expanded}
          hoverFlip={false}
          clickFlip={false}
          // The same QR.me as signing in: the namespace the claim is made in is written around it (the name as it is typed).
          perimeterLabel={username.trim() && namespace ? `${username.trim()}.${namespace}` : (qrBorder?.label ?? namespace ?? undefined)}
          status={qrBorder?.status}
          statusLabel={qrBorder?.statusLabel}
          perimeterRootLabel={namespace || undefined}
          data-gui-node-id="Claim.qr.code"
          style={{ transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1), height 320ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </Box>

      <Typography
        variant="body2"
        data-gui-node-id="Claim.heading"
        sx={{ textAlign: 'center', fontWeight: 600, fontSize: '0.8125rem', color: 'text.secondary', mt: compact ? 0.75 : 1, mb: compact ? -0.25 : -0.5 }}
      >
        Claim new username
      </Typography>
      <TextField
        label="Username"
        inputProps={{ 'aria-label': 'Username' }}
        size={compact ? 'small' : undefined}
        data-gui-node-id="Claim.username"
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        disabled={pending}
        autoFocus
        fullWidth
      />
      <TextField
        label="Secret"
        inputProps={{ 'aria-label': 'Secret' }}
        size={compact ? 'small' : undefined}
        data-gui-node-id="Claim.secret"
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={pending}
        fullWidth
      />
      <TextField
        label="Confirm Secret"
        inputProps={{ 'aria-label': 'Confirm Secret' }}
        size={compact ? 'small' : undefined}
        data-gui-node-id="Claim.confirmSecret"
        type="password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        disabled={pending}
        error={secretsMismatch}
        fullWidth
      />

      {(secretsMismatch || (attempted && error) || derivationError) && !pending && (
        <Typography variant="body2" role="alert" data-gui-node-id="Claim.error" sx={{ color: 'error.main' }}>
          {secretsMismatch ? 'Secrets do not match.' : attempted && error ? claimErrorText(error) : derivationError!.message}
        </Typography>
      )}
      {pending && slow && (
        <Typography variant="body2" role="status" aria-live="polite" data-gui-node-id="Claim.slow" sx={{ color: 'text.secondary' }}>
          Still working: the server is slow. Keep this open, your name is confirmed before anything is shown.
        </Typography>
      )}

      <Box
        component="button"
        type="submit"
        disabled={pending || !canSubmit}
        data-gui-node-id="Claim.submit"
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 1,
          p: 0.75,
          minHeight: px(CONTROL_HEIGHT),
          boxSizing: 'border-box',
          border: '1px solid',
          borderColor: 'primary.main',
          borderRadius: 1,
          background: 'transparent',
          color: 'primary.main',
          cursor: pending ? 'wait' : 'pointer',
          fontWeight: 600,
          '&:hover': { bgcolor: 'action.hover' },
          '&:disabled': { opacity: pending ? 0.7 : 0.4, cursor: pending ? 'wait' : 'not-allowed', bgcolor: 'transparent' },
        }}
      >
        <Typography variant="body2" sx={{ fontWeight: 600 }}>
          {pending ? '…' : 'Claim'}
        </Typography>
      </Box>

    </Box>
  );
}
