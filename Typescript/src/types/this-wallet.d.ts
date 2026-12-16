// this-wallet.d.ts -- this.wallet/eth (neurons-me/.wallet, wallet.npm/src/types/eth/index.js): the Ethereum profile the
// Wallet branch displays. Resolved by vite.config.js to packages/wallet beside this package, or to thisWallet.stub.ts
// (defaultNetworks null: the branch shows its sample) when absent.
declare module 'this.wallet/eth' {
  type EvmNetwork = import('../gui/All.This/Cleaker/Wallet/thisWalletTree').EvmNetwork;
  export interface DerivedAccount { index: number; path: string; address: string }
  export interface EthIndexState { next: number; hidden: readonly number[] }
  export type RpcRoute = 'proxy' | 'network' | 'public';
  export interface RpcCandidate { url: string; route: RpcRoute; fallback: boolean }
  export const defaultNetworks: Record<string, EvmNetwork> | null;
  export const DEFAULT_TESTNET: string;
  export const RPCS: Record<string, string[]> | null;
  export function isTestnet(cfg: EvmNetwork): boolean;
  export function proxyUrl(proxyBase: string, network: string): string;
  export function rpcCandidates(network: string, cfg: EvmNetwork, opts?: { proxyBase?: string | null; publicRpcs?: Readonly<Record<string, readonly string[]>> | null }): RpcCandidate[];
  export const BIP44_ACCOUNT_PATH: string;
  export function bip44Path(index: number): string;
  export function generateMnemonic(words?: 12 | 24): string;
  export function isValidMnemonic(phrase: string): boolean;
  export function deriveAccounts(phrase: string, indexes: readonly number[]): DerivedAccount[];
  export function deriveAccount(phrase: string, index: number): DerivedAccount;
  export const GAP_LIMIT: number;
  export function initialIndexState(): EthIndexState;
  export function visibleIndexes(state: EthIndexState): number[];
  export function nextAccount(state: EthIndexState): { state: EthIndexState; index: number };
  export function hideIndex(state: EthIndexState, index: number): EthIndexState;
  export function showIndex(state: EthIndexState, index: number): EthIndexState;
  export function longestGap(state: EthIndexState, used: ReadonlySet<number>): number;
  export function gapWarning(state: EthIndexState, used: ReadonlySet<number>): boolean;
}
