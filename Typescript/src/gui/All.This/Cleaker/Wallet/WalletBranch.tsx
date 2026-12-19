// WalletBranch.tsx — the Wallet branch as a thin adapter over BranchLevel. Its tree comes from this.wallet (the .wallet
// package beside this one: its wallet types and default EVM networks), plus Sepolia as the default testnet:
//   wallet.ethereum.<network>.<account>     my accounts (TESTNETS only): BIP44 m/44'/60'/0'/0/<index> of the wallet's OWN
//                                           random BIP39 phrase — the same addresses as MetaMask — and addresses I only watch
// The phrase is not derived from the .me root: .me only keeps it, encrypted, in a secret branch (a stub here: nothing is
// stored). The index state { next, hidden } is private and needs a backup (also a stub). Testnet only: no real funds until
// derivation, recovery and tests are closed; mainnet stays read-only for watched addresses.
//   + Add   wallet.ethereum: a network (this.wallet's addNetwork) · a testnet: the next account, or watch an address ·
//           a mainnet: watch an address. Each level declares that in `accepts`.
//   ⋯       Hide this account (out of view; its index is never reissued) · Hidden accounts (show one again).
// Balances are read-only eth_getBalance calls in this.wallet's RPC order: Sui's wallet.crate proxy first (VITE_THIS_WALLET_PROXY,
// e.g. http://127.0.0.1:7878/rpc), then the network's RPC and the public RPCs, labelled as the fallback. Nothing signs, nothing sends.
// PROTOTYPE: the phrase is a DEMO phrase generated in memory when the branch mounts, never displayed, never stored. When
// this.wallet is not beside this package (the alias resolves to thisWallet.stub.ts), the branch shows its sample tree.
import * as React from 'react';
import {
  DEFAULT_TESTNET, GAP_LIMIT, RPCS, bip44Path, defaultNetworks, deriveAccounts, gapWarning, generateMnemonic, hideIndex, initialIndexState,
  isTestnet, longestGap, nextAccount, rpcCandidates, showIndex, visibleIndexes, type EthIndexState, type RpcCandidate,
} from 'this.wallet/eth';
import { Box, Typography } from '@/gui/Atoms';
import BranchLevel, { NewChildForm, type BranchAdapter, type ChildSpec, type LevelAction, type LevelNode } from '@/gui/Layout/BranchPanes/BranchLevel';
import { WALLET_SAMPLE, addWalletChild, newChildIsData, walletNodeAt, type WalletNode } from './walletSample';
import {
  DEMO_ACCOUNT, PHRASE_NOTE, addNetwork, balanceKey, formatWei, isEvmAddress, thisWalletTree,
  type BalanceState, type EvmNetwork, type EvmNetworks, type WatchedAccount,
} from './thisWalletTree';

const PROXY = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_THIS_WALLET_PROXY || null;

const asLevelNode = (n: WalletNode): LevelNode => ({
  id: n.id, label: n.label, icon: n.icon ?? 'circle', status: n.status, tone: n.tone, group: n.group, kind: n.children ? 'branch' : 'row',
});

/** One read-only JSON-RPC eth_getBalance, trying each candidate in turn; never sends anything but the public address. */
async function readBalance(candidates: readonly RpcCandidate[], address: string): Promise<BalanceState> {
  let last = 'no RPC for this network';
  for (const { url, route } of candidates) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_getBalance', params: [address, 'latest'] }) });
      const json = await res.json();
      if (typeof json?.result === 'string') return { state: 'ok', value: formatWei(json.result), rpc: url, route };
      last = String(json?.error?.message ?? json?.error ?? 'HTTP ' + res.status).slice(0, 60);
    } catch (e) { last = String((e as Error)?.message ?? e).slice(0, 60); }
  }
  return { state: 'error', message: last };
}

export default function WalletBranch(props: { path: string[]; onPath: (path: string[]) => void; walks?: readonly (readonly string[])[]; onToggle?: (node: string[]) => void; leafOnly?: boolean }) {
  return defaultNetworks ? <ThisWalletBranch {...props} networks0={defaultNetworks} /> : <SampleWalletBranch {...props} />;
}

const btn = (t: any, accent = false) => ({ px: 1.5, py: 0.75, borderRadius: 1, border: '1px solid ' + (accent ? t.palette.primary.main : t.palette.divider), bgcolor: 'transparent',
  color: accent ? t.palette.primary.main : t.palette.text.secondary, font: 'inherit', fontSize: '0.8rem', cursor: 'pointer', textAlign: 'left' as const });
const caption = { color: 'text.secondary', display: 'block' } as const;
const chip = (t: any, tone: 'warn' | 'ok') => ({ display: 'inline-block', px: 0.75, py: 0.1, mr: 0.75, borderRadius: 1, fontSize: '0.62rem', fontWeight: 700, letterSpacing: '0.04em',
  border: '1px solid ' + (tone === 'warn' ? t.palette.warning.main : t.palette.divider), color: tone === 'warn' ? t.palette.warning.main : t.palette.text.secondary });

function ThisWalletBranch({ path, onPath, walks, onToggle, leafOnly = false, networks0 }: { path: string[]; onPath: (path: string[]) => void; walks?: readonly (readonly string[])[]; onToggle?: (node: string[]) => void; leafOnly?: boolean; networks0: Record<string, EvmNetwork> }) {
  const [phrase] = React.useState(() => generateMnemonic()); // DEMO phrase: memory only, never shown
  const [index, setIndex] = React.useState<EthIndexState>(initialIndexState);
  const [networks, setNetworks] = React.useState<EvmNetworks>(() => (networks0[DEFAULT_TESTNET] ? { [DEFAULT_TESTNET]: networks0[DEFAULT_TESTNET], ...networks0 } : { ...networks0 }));
  const [accounts, setAccounts] = React.useState<Record<string, WatchedAccount[]>>({ mainnet: [DEMO_ACCOUNT] });
  const [balances, setBalances] = React.useState<Record<string, BalanceState>>({});

  const visible = visibleIndexes(index);
  const derived = React.useMemo(() => deriveAccounts(phrase, visible), [phrase, visible.join()]);
  const root = React.useMemo(() => thisWalletTree(networks, accounts, balances, derived, isTestnet), [networks, accounts, balances, derived]);

  // Read the balance of each account shown on the open network (once per address; read-only).
  const [type, net, sel] = path;
  const netCfg = type === 'ethereum' && net ? networks[net] : undefined;
  const shown = netCfg ? [...(isTestnet(netCfg) ? derived : []).map((d) => d.address), ...(accounts[net] ?? []).map((a) => a.address)] : [];
  React.useEffect(() => {
    if (!netCfg) return;
    for (const address of shown) {
      const key = balanceKey(net, address);
      if (balances[key]) continue;
      setBalances((b) => ({ ...b, [key]: { state: 'reading' } }));
      void readBalance(rpcCandidates(net, netCfg, { proxyBase: PROXY, publicRpcs: RPCS }), address).then((r) => setBalances((b) => ({ ...b, [key]: r })));
    }
  }, [netCfg, net, shown.join(), balances]);

  // gap limit (stub): an index counts as used once a read shows a balance on the open network (the real signal is its transaction count)
  const used = new Set(derived.filter((d) => { const b = netCfg ? balances[balanceKey(net, d.address)] : undefined; return b?.state === 'ok' && b.value !== '0'; }).map((d) => d.index));
  const gap = longestGap(index, used);
  const selIndex = netCfg && sel && /^\d+$/.test(sel) ? Number(sel) : null;
  const selWatched = netCfg && sel && isEvmAddress(sel) ? sel : null;

  const actions: LevelAction[] = [
    ...(selIndex !== null ? [{ id: 'hide', label: 'Hide account #' + selIndex, icon: 'visibility_off', render: (close: () => void) => (
      <Box data-hide-account="" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="body2" sx={{ fontSize: '0.8rem' }}>
          Account #{selIndex} leaves the view. Its address stays on the chain, with its history and any funds, and the phrase still
          derives it ({bip44Path(selIndex)}). Its number is never given out again: + Add creates #{index.next}. Hidden or unused
          numbers add up toward the {GAP_LIMIT}-account gap that standard wallets stop scanning at.
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          <Box component="button" type="button" onClick={close} sx={(t) => btn(t)}>Cancel</Box>
          <Box component="button" type="button" data-hide-confirm="" sx={(t) => btn(t, true)}
            onClick={() => { setIndex((s) => hideIndex(s, selIndex)); close(); onPath(path.slice(0, 2)); }}>Hide #{selIndex}</Box>
        </Box>
      </Box>
    ) }] : []),
    ...(selWatched ? [{ id: 'unwatch', label: 'Stop watching', icon: 'visibility_off', render: (close: () => void) => (
      <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
        <Box component="button" type="button" onClick={close} sx={(t) => btn(t)}>Cancel</Box>
        <Box component="button" type="button" sx={(t) => btn(t, true)} onClick={() => {
          setAccounts((m) => ({ ...m, [net]: (m[net] ?? []).filter((a) => a.address !== selWatched) })); close(); onPath(path.slice(0, 2));
        }}>Stop watching {selWatched.slice(0, 6)}…</Box>
      </Box>
    ) }] : []),
    ...(index.hidden.length ? [{ id: 'hidden', label: 'Hidden accounts (' + index.hidden.length + ')', icon: 'history', render: (close: () => void) => (
      <Box data-hidden-accounts="" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Typography variant="caption" sx={caption}>Showing one again brings back the same address, with its public history.</Typography>
        {index.hidden.map((i) => (
          <Box key={i} component="button" type="button" sx={(t) => btn(t)} onClick={() => { setIndex((s) => showIndex(s, i)); close(); }}>
            Show account #{i} again
          </Box>
        ))}
      </Box>
    ) }] : []),
  ];

  const watchSpec = (network: string): ChildSpec => ({
    kind: 'address', noun: 'watched address',
    form: (done, cancel, name) => (
      <NewChildForm valueLabel="Address (0x…)" onCancel={cancel} initialName={name}
        validate={(_, v) => (!isEvmAddress(v) ? 'Not an address (0x + 40 hex)'
          : (accounts[network] ?? []).some((a) => a.address.toLowerCase() === v.toLowerCase()) ? 'Already watched here' : null)}
        onCreate={(label, address) => { setAccounts((m) => ({ ...m, [network]: [...(m[network] ?? []), { label, address }] })); done(); }} />
    ),
  });
  const nextSpec: ChildSpec = {
    kind: 'next', noun: 'next account',
    form: (done) => (
      <Box data-add-account="" sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Box component="button" type="button" data-derive-next="" sx={(t) => btn(t, true)} onClick={() => { setIndex((s) => nextAccount(s).state); done(); }}>
          + Account #{index.next} <Box component="span" sx={{ opacity: 0.7 }}>· {bip44Path(index.next)}</Box>
        </Box>
        <Typography variant="caption" sx={caption}>Standard BIP44 from the wallet's own phrase: MetaMask gives the same account for the same phrase.</Typography>
      </Box>
    ),
  };
  const networkSpec: ChildSpec = {
    kind: 'name', noun: 'network',
    form: (done, cancel, name) => (
      <NewChildForm valueLabel="RPC URL (optional)" onCancel={cancel} initialName={name}
        validate={(_, v) => (!v || /^https?:\/\//.test(v) ? null : 'An RPC URL starts with https://')}
        onCreate={(label, rpcUrl) => { setNetworks((n) => addNetwork(n, label, rpcUrl).networks); done(); }} />
    ),
  };

  const adapter: BranchAdapter = {
    branch: 'wallet',
    nodeIdPrefix: 'wallet.node',
    children: (at) => (walletNodeAt(root, at)?.children ?? []).map(asLevelNode),
    // what each level accepts: under wallet.ethereum a network; under a testnet the next account (default) or an address to
    // watch; under a mainnet only an address to watch (no keys, no real funds)
    accepts: (at) => {
      if (at[0] !== 'ethereum') return [];
      if (at.length === 1) return [networkSpec];
      if (at.length === 2 && networks[at[1]]) return isTestnet(networks[at[1]]) ? [nextSpec, watchSpec(at[1])] : [watchSpec(at[1])];
      return [];
    },
    banner: (at) => (
      <Box data-wallet-banner="" sx={(t) => ({ display: 'flex', flexDirection: 'column', gap: 0.5, px: 1.25, py: 0.75, borderRadius: 1, border: '1px solid ' + t.palette.divider })}>
        <Typography variant="caption" data-testnet-label="" sx={caption}>
          <Box component="span" sx={(t) => chip(t, 'warn')}>TESTNET ONLY</Box>
          {at[0] === 'ethereum' && at[1] && networks[at[1]] && !isTestnet(networks[at[1]])
            ? networks[at[1]].name + ' is read-only: watched addresses, no keys, no real funds.'
            : 'Sepolia by default. No real funds until derivation, recovery and tests are closed.'}
        </Typography>
        {at[0] === 'ethereum' ? (
          <>
            <Typography variant="caption" data-phrase-note="" sx={caption}>
              <Box component="span" sx={(t) => chip(t, 'ok')}>PHRASE</Box>
              24 words of its own (random, not from your .me root) · {PHRASE_NOTE}: .me keeps it, never generates it.
            </Typography>
            <Typography variant="caption" data-index-private="" sx={caption}>
              <Box component="span" sx={(t) => chip(t, 'ok')}>PRIVATE</Box>
              Account index (next {index.next}, {index.hidden.length} hidden): private, needs a backup (stub).
            </Typography>
            {gapWarning(index, used) ? (
              <Typography variant="caption" data-gap-warning="" sx={(t) => ({ ...caption, color: t.palette.warning.main })}>
                {gap} hidden or unused accounts in a row: standard wallets recovering this phrase may stop scanning at {GAP_LIMIT} (BIP44 gap limit).
              </Typography>
            ) : null}
          </>
        ) : null}
      </Box>
    ),
    actions,
    empty: (at) => at.length === 1 && at[0] !== 'ethereum' ? 'this.wallet has no ' + at[0] + ' handler yet — only Ethereum (EVM).'
      : at.length === 2 ? 'No accounts here yet — + Add creates one or watches an address.' : undefined,
    note: 'this.wallet · BIP44 · ' + (PROXY ? 'wallet.crate proxy, public RPC as fallback' : 'public RPC (fallback; no proxy set)') + ' · read-only',
  };
  return <BranchLevel adapter={adapter} path={path} onPath={onPath} walks={walks} onToggle={onToggle} leafOnly={leafOnly} />;
}

function SampleWalletBranch({ path, onPath, walks, onToggle, leafOnly = false }: { path: string[]; onPath: (path: string[]) => void; walks?: readonly (readonly string[])[]; onToggle?: (node: string[]) => void; leafOnly?: boolean }) {
  const [root, setRoot] = React.useState(WALLET_SAMPLE);
  const adapter: BranchAdapter = {
    branch: 'wallet',
    nodeIdPrefix: 'wallet.node',
    children: (at) => (walletNodeAt(root, at)?.children ?? []).map(asLevelNode),
    // the sample tree accepts a name (+ an optional value) under any place
    accepts: (at) => (walletNodeAt(root, at)?.children ? [{
      kind: 'name', noun: 'child',
      form: (done, cancel, name) => {
        const parent = walletNodeAt(root, at);
        return <NewChildForm valueLabel={parent && newChildIsData(parent) ? 'Amount / value (optional)' : 'Status line (optional)'} onCancel={cancel} initialName={name}
          onCreate={(label, value) => { setRoot((r) => addWalletChild(r, at, label, value || undefined).root); done(); }} />;
      },
    }] : []),
    note: 'sample data (this.wallet not found)',
  };
  return <BranchLevel adapter={adapter} path={path} onPath={onPath} walks={walks} onToggle={onToggle} leafOnly={leafOnly} />;
}
