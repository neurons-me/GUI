// thisWalletTree.ts — the Wallet branch's tree from this.wallet (neurons-me/.wallet, wallet.npm): its wallet types (the
// handlers its Wallet façade can create) and default EVM networks; under each network, the accounts that are MINE — BIP44
// accounts of the wallet's own phrase (derived by this.wallet/eth), TESTNETS ONLY for now — and the addresses I only WATCH (any network).
//   wallet.ethereum.sepolia.0            account #0, m/44'/60'/0'/0/0
//   wallet.ethereum.mainnet.0xd8dA…6045  a watched address (no key; read-only)
// Display only: networks, accounts, derivation, RPC order and testnet rules come from this.wallet/eth; the branch passes
// them in (no React, no fetch, no runtime import of this.wallet here).
import { childId } from '../../../Layout/BranchPanes/branchPath';
import type { WalletNode } from './walletSample';
import type { DerivedAccount, RpcRoute } from 'this.wallet/eth';

/** One network entry as this.wallet's ethereum handler reads it (src/types/eth/ethereum_default_networks.js). */
export interface EvmNetwork {
  chainId?: number;
  name: string;
  rpcUrl?: string;
  rpcUrlTemplate?: string;
  proxyBase?: string;
  explorer?: string;
  symbol?: string;
  requiresApiKey?: boolean;
  testnet?: boolean;
}
export type EvmNetworks = Record<string, EvmNetwork>;
/** An address watched on a network (no key: this view never signs). */
export interface WatchedAccount { address: string; label: string }
export type BalanceState = { state: 'reading' } | { state: 'ok'; value: string; rpc: string; route: RpcRoute } | { state: 'error'; message: string };

/** Which networks may hold my accounts (testnet only for now): this.wallet's isTestnet, passed in by the branch. */
export type TestnetRule = (cfg: EvmNetwork) => boolean;
const flaggedTestnet: TestnetRule = (cfg) => cfg.testnet === true;

/** this.wallet's handler types (wallet.npm src/wallet.js createHandler); only ethereum is implemented there today. */
export const WALLET_TYPES = [
  { id: 'ethereum', label: 'Ethereum', icon: 'diamond', implemented: true },
  { id: 'bitcoin', label: 'Bitcoin', icon: 'currency_bitcoin', implemented: false },
  { id: 'stellar', label: 'Stellar', icon: 'star', implemented: false },
] as const;

export const MINE = "Mine · BIP44 from the wallet's own phrase";
export const WATCHING = 'Watching · address only';
/** What the Key row says about a derived account: the phrase is the wallet's own, kept encrypted by .me (a stub here). */
export const PHRASE_NOTE = 'guardada cifrada en .me (stub)';

/** A public, well-known address, only to show a real balance read (no key involved). */
export const DEMO_ACCOUNT: WatchedAccount = { address: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', label: 'vitalik.eth (public demo)' };

export const isEvmAddress = (s: string): boolean => /^0x[0-9a-fA-F]{40}$/.test(s.trim());
export const shortAddress = (a: string): string => a.slice(0, 6) + '…' + a.slice(-4);
export const balanceKey = (network: string, address: string): string => network + ':' + address.toLowerCase();

/** A hex wei amount as a decimal coin amount (18 decimals), at most `digits` decimals: 0x52b0a7710dc57172 → "5.9584". */
export function formatWei(hex: string, digits = 4): string {
  const wei = BigInt(hex);
  const unit = 10n ** 18n;
  const whole = wei / unit;
  const frac = (wei % unit).toString().padStart(18, '0').slice(0, digits).replace(/0+$/, '');
  return whole.toString() + (frac ? '.' + frac : '');
}

/** Where a balance was read from, for a row: "wallet.crate proxy · 127.0.0.1:7878", "network RPC (fallback) · host" or
 *  "public RPC (fallback) · host". */
export function rpcLabel(rpc: string, route: RpcRoute): string {
  const host = new URL(rpc).host;
  return route === 'proxy' ? 'wallet.crate proxy · ' + host : (route === 'network' ? 'network RPC' : 'public RPC') + ' (fallback) · ' + host;
}

const balanceLine = (b: BalanceState | undefined, symbol: string): string =>
  !b ? '' : b.state === 'reading' ? 'reading…' : b.state === 'ok' ? b.value + ' ' + symbol : 'unavailable';

function accountRows(b: BalanceState | undefined, cfg: EvmNetwork, address: string, derivedPath?: string): WalletNode[] {
  const symbol = cfg.symbol || 'ETH';
  return [
    { id: 'balance', label: 'Balance', icon: 'savings', status: balanceLine(b, symbol) || '—', tone: b?.state === 'ok' ? 'in' : 'muted' },
    { id: 'address', label: 'Address', icon: 'tag', status: shortAddress(address) },
    derivedPath
      ? { id: 'key', label: 'Key', icon: 'key', status: derivedPath + ' · ' + PHRASE_NOTE }
      : { id: 'key', label: 'Key', icon: 'visibility', status: 'none — watching only' },
    { id: 'chain', label: cfg.name, icon: 'lan', status: cfg.chainId ? 'chainId ' + cfg.chainId : 'custom' },
    ...(b?.state === 'ok' ? [{ id: 'rpc', label: 'Read from', icon: 'dns', status: rpcLabel(b.rpc, b.route) }] : []),
    ...(b?.state === 'error' ? [{ id: 'rpc', label: 'RPC', icon: 'error', status: b.message }] : []),
    ...(cfg.explorer ? [{ id: 'explorer', label: 'Explorer', icon: 'open_in_new', status: new URL(cfg.explorer).host }] : []),
  ];
}

/** The tree: wallet → type → network → (my accounts — testnets only —, watched addresses) → their data. */
export function thisWalletTree(
  networks: EvmNetworks,
  accounts: Readonly<Record<string, readonly WatchedAccount[]>>,
  balances: Readonly<Record<string, BalanceState>>,
  derived: readonly DerivedAccount[] = [],
  isTestnet: TestnetRule = flaggedTestnet,
): WalletNode {
  const netKeys = Object.keys(networks);
  return {
    id: 'wallet', label: 'Wallet', icon: 'account_balance_wallet',
    children: WALLET_TYPES.map((t): WalletNode => (t.id !== 'ethereum' ? {
      id: t.id, label: t.label, icon: t.icon, status: 'not in this.wallet yet', children: [],
    } : {
      id: t.id, label: t.label, icon: t.icon, status: netKeys.length + ' networks · ' + derived.length + ' mine (testnet)',
      children: netKeys.map((key): WalletNode => {
        const cfg = networks[key];
        const symbol = cfg.symbol || 'ETH';
        const watched = accounts[key] ?? [];
        const mine = isTestnet(cfg) ? derived : [];
        const line = (address: string) => {
          const b = balances[balanceKey(key, address)];
          return shortAddress(address) + (b ? ' · ' + balanceLine(b, symbol) : '');
        };
        return {
          id: key, label: cfg.name, icon: 'lan',
          status: [cfg.chainId ? 'chainId ' + cfg.chainId : 'custom', symbol, isTestnet(cfg) ? 'testnet' : 'watch only', cfg.requiresApiKey ? 'needs API key' : '',
            mine.length ? mine.length + ' mine' : '', watched.length ? watched.length + ' watched' : ''].filter(Boolean).join(' · '),
          children: [
            ...mine.map((d): WalletNode => ({
              id: String(d.index), label: 'Account #' + d.index, icon: 'account_balance_wallet', group: MINE, status: line(d.address),
              children: accountRows(balances[balanceKey(key, d.address)], cfg, d.address, d.path),
            })),
            ...watched.map((a): WalletNode => ({
              id: a.address, label: a.label, icon: 'visibility', group: WATCHING, status: line(a.address),
              children: accountRows(balances[balanceKey(key, a.address)], cfg, a.address),
            })),
          ],
        };
      }),
    })),
  };
}

/** this.wallet's addNetwork(name, config), as a new child of wallet.ethereum. */
export function addNetwork(networks: EvmNetworks, label: string, rpcUrl: string): { networks: EvmNetworks; id: string } {
  const id = childId(label, Object.keys(networks));
  return { networks: { ...networks, [id]: { name: label, ...(rpcUrl ? { rpcUrl } : {}), symbol: 'ETH' } }, id };
}
